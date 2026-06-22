import gradio as gr
import PyPDF2
import re
from classifier import QwenBloomClassifier
import pandas as pd

# Initialize classifier
print("Loading classifier...")
with open('bloom_reference.md.txt', 'r', encoding='utf-8') as f:
    reference_guide = f.read()

classifier = QwenBloomClassifier(model_name="qwen3:4b")
print("Classifier ready!")

def extract_questions_from_pdf(pdf_file):
    """Extract questions from uploaded PDF file"""
    if pdf_file is None:
        return "Please upload a PDF file.", None
    
    try:
        # Read PDF
        pdf_reader = PyPDF2.PdfReader(pdf_file.name)
        text = ""
        
        # Extract text from all pages
        for page in pdf_reader.pages:
            text += page.extract_text() + "\n"
        
        # Extract questions using multiple patterns
        questions = []
        
        # Pattern 1: Numbered questions (1-, 2-, 1., 2., etc.)
        # Matches: "1- What is...", "2. Explain...", etc.
        numbered_pattern = r'(?:^|\n)\s*(\d+[\.\-\)]\s*[^\n]+?)(?=\n\s*\d+[\.\-\)]|\n\n|$)'
        numbered_matches = re.findall(numbered_pattern, text, re.MULTILINE | re.DOTALL)
        for match in numbered_matches:
            # Clean up the match
            cleaned = re.sub(r'^\d+[\.\-\)]\s*', '', match).strip()
            if len(cleaned) > 15:  # Minimum length for a question
                questions.append(cleaned)
        
        # Pattern 2: Lines ending with "?"
        question_pattern1 = r'([^.!?\n]{15,}\?)'
        matches1 = re.findall(question_pattern1, text)
        questions.extend([q.strip() for q in matches1 if len(q.strip()) > 15])
        
        # Pattern 3: Lines starting with question words (English)
        question_pattern2 = r'(?:^|\n)((?:What|Who|When|Where|Why|How|Which|Can|Could|Would|Should|Is|Are|Do|Does|Did|List|Describe|Explain|Define|Compare|Analyze|Evaluate|Design|Create|Identify|Discuss)[^\n]{15,}?)(?=\n|$)'
        matches2 = re.findall(question_pattern2, text, re.MULTILINE | re.IGNORECASE)
        questions.extend([q.strip() for q in matches2 if len(q.strip()) > 15])
        
        # Pattern 4: Arabic questions (ending with ؟)
        question_pattern3 = r'([^.!؟\n]{15,}؟)'
        matches3 = re.findall(question_pattern3, text)
        questions.extend([q.strip() for q in matches3 if len(q.strip()) > 15])
        
        # Pattern 5: Arabic questions starting with question words
        arabic_question_words = r'(?:ما|من|متى|أين|لماذا|كيف|هل|اذكر|صف|اشرح|عرف|قارن|حلل|قيم|صمم)'
        question_pattern4 = r'(?:^|\n)(' + arabic_question_words + r'[^\n]{15,}?)(?=\n|$)'
        matches4 = re.findall(question_pattern4, text, re.MULTILINE)
        questions.extend([q.strip() for q in matches4 if len(q.strip()) > 15])
        
        # Remove duplicates while preserving order
        seen = set()
        unique_questions = []
        for q in questions:
            # Normalize for comparison (remove extra spaces, numbers at start)
            normalized = re.sub(r'^\d+[\.\-\)]\s*', '', q).strip().lower()
            if normalized not in seen and len(q) > 15:
                seen.add(normalized)
                unique_questions.append(q)
        
        if not unique_questions:
            return f"No questions found in the PDF.\n\nExtracted text preview:\n{text[:500]}...", None
        
        # Return extracted text and questions
        extracted_text = f"Found {len(unique_questions)} questions:\n\n" + "\n\n".join([f"{i+1}. {q}" for i, q in enumerate(unique_questions)])
        return extracted_text, unique_questions
        
    except Exception as e:
        return f"Error extracting questions: {str(e)}", None

def classify_questions(pdf_file, progress=gr.Progress()):
    """Extract and classify questions from PDF"""
    if pdf_file is None:
        return "Please upload a PDF file.", None
    
    # Extract questions
    extraction_result, questions = extract_questions_from_pdf(pdf_file)
    
    if questions is None:
        return extraction_result, None
    
    # Classify each question
    results = []
    progress(0, desc="Starting classification...")
    
    for i, question in enumerate(questions):
        progress((i + 1) / len(questions), desc=f"Classifying question {i+1}/{len(questions)}")
        
        # Detect language
        language = 'ar' if any('\u0600' <= c <= '\u06FF' for c in question) else 'en'
        
        # Classify
        label, raw_response = classifier.classify(question, reference_guide, language=language)
        
        results.append({
            'Question': question,
            'Language': 'Arabic' if language == 'ar' else 'English',
            'Bloom Level': label if label else 'Unknown',
            'Raw Response': raw_response[:200] + '...' if len(raw_response) > 200 else raw_response
        })
    
    # Create DataFrame
    df = pd.DataFrame(results)
    
    # Summary statistics
    summary = f"\n\n📊 Summary:\n"
    summary += f"Total Questions: {len(results)}\n"
    summary += f"English: {sum(1 for r in results if r['Language'] == 'English')}\n"
    summary += f"Arabic: {sum(1 for r in results if r['Language'] == 'Arabic')}\n\n"
    summary += "Bloom's Taxonomy Distribution:\n"
    
    level_counts = df['Bloom Level'].value_counts()
    for level, count in level_counts.items():
        summary += f"  {level}: {count}\n"
    
    return summary, df

def classify_single_question(question, language):
    """Classify a single question"""
    if not question.strip():
        return "Please enter a question."
    
    # Auto-detect if set to auto
    if language == "Auto-detect":
        language = 'ar' if any('\u0600' <= c <= '\u06FF' for c in question) else 'en'
    else:
        language = 'ar' if language == "Arabic" else 'en'
    
    # Classify
    label, raw_response = classifier.classify(question, reference_guide, language=language)
    
    result = f"🎯 Classification Result:\n\n"
    result += f"Question: {question}\n\n"
    result += f"Language: {'Arabic' if language == 'ar' else 'English'}\n\n"
    result += f"Bloom's Level: {label if label else 'Unknown'}\n\n"
    result += f"Raw Response: {raw_response}"
    
    return result

# Create Gradio Interface
with gr.Blocks(title="Bloom's Taxonomy Classifier", theme=gr.themes.Soft()) as demo:
    gr.Markdown("""
    # 📚 Bloom's Taxonomy Question Classifier
    
    Classify educational questions into Bloom's Taxonomy levels using AI.
    Supports both English and Arabic questions.
    """)
    
    with gr.Tabs():
        # Tab 1: PDF Upload
        with gr.Tab("📄 PDF Upload"):
            gr.Markdown("""
            Upload a PDF file containing questions. The system will:
            1. Extract all questions from the PDF
            2. Classify each question into Bloom's Taxonomy levels
            3. Provide a summary and detailed results
            """)
            
            with gr.Row():
                with gr.Column():
                    pdf_input = gr.File(
                        label="Upload PDF File",
                        file_types=[".pdf"],
                        type="filepath"
                    )
                    classify_btn = gr.Button("Extract & Classify Questions", variant="primary", size="lg")
                
                with gr.Column():
                    summary_output = gr.Textbox(
                        label="Summary",
                        lines=15,
                        max_lines=20
                    )
            
            results_output = gr.Dataframe(
                label="Detailed Results",
                headers=['Question', 'Language', 'Bloom Level', 'Raw Response'],
                wrap=True
            )
            
            classify_btn.click(
                fn=classify_questions,
                inputs=[pdf_input],
                outputs=[summary_output, results_output]
            )
        
        # Tab 2: Single Question
        with gr.Tab("✏️ Single Question"):
            gr.Markdown("""
            Enter a single question to classify it into Bloom's Taxonomy levels.
            """)
            
            with gr.Row():
                with gr.Column():
                    question_input = gr.Textbox(
                        label="Enter Question",
                        placeholder="e.g., What is the capital of Egypt?",
                        lines=3
                    )
                    language_choice = gr.Radio(
                        choices=["Auto-detect", "English", "Arabic"],
                        value="Auto-detect",
                        label="Language"
                    )
                    single_classify_btn = gr.Button("Classify Question", variant="primary")
                
                with gr.Column():
                    single_result_output = gr.Textbox(
                        label="Classification Result",
                        lines=10
                    )
            
            single_classify_btn.click(
                fn=classify_single_question,
                inputs=[question_input, language_choice],
                outputs=[single_result_output]
            )
        
        # Tab 3: About
        with gr.Tab("ℹ️ About"):
            gr.Markdown("""
            ## Bloom's Taxonomy Levels
            
            1. **Remembering (تذكر)**: Recall facts from memory
               - Keywords: define, list, name, state, identify
            
            2. **Understanding (فهم)**: Explain meaning and concepts
               - Keywords: explain, summarize, interpret, compare
            
            3. **Applying (تطبيق)**: Use knowledge in new situations
               - Keywords: apply, calculate, solve, demonstrate
            
            4. **Analyzing (تحليل)**: Break down and examine relationships
               - Keywords: analyze, compare deeply, differentiate
            
            5. **Evaluating (تقويم)**: Make judgments with criteria
               - Keywords: evaluate, judge, critique, justify
            
            6. **Creating (إبداع)**: Generate something new
               - Keywords: design, create, plan, compose
            
            ---
            
            ### Technical Details
            - **Model**: Qwen3 4B (via Ollama)
            - **Languages**: English, Arabic
            - **Processing Time**: ~10-60 seconds per question
            
            ### How It Works
            1. Questions are extracted from PDF or entered manually
            2. Language is automatically detected
            3. AI model analyzes the question using Bloom's Taxonomy reference
            4. Classification result is returned with confidence
            """)

if __name__ == "__main__":
    demo.launch(share=False, server_name="127.0.0.1", server_port=7860)
