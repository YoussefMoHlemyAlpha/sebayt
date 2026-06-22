from classifier import QwenBloomClassifier
import sys
import io

# Fix encoding for Windows console
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')

def main():
    print("Loading Ollama Bloom's Classifier...")
    
    # Load your reference guide
    with open('bloom_reference.md.txt', 'r', encoding='utf-8') as f:
        reference_guide = f.read()
    
    # Initialize classifier (using qwen3:4b)
    classifier = QwenBloomClassifier(model_name="qwen3:4b")
    
    # Full test suite: 12 questions (6 English + 6 Arabic)
    test_questions = [
        # English tests
        ("What is the capital of Egypt?", "en", "Remembering"),
        ("Explain photosynthesis in your own words.", "en", "Understanding"),
        ("How do you use Ohm's law to calculate current?", "en", "Applying"),
        ("Compare democratic and authoritarian systems.", "en", "Analyzing"),
        ("Evaluate the effectiveness of this education policy.", "en", "Evaluating"),
        ("Design a campaign to reduce plastic waste.", "en", "Creating"),
        
        # Arabic tests
        ("ما هي عاصمة المملكة العربية السعودية؟", "ar", "تذكر"),
        ("اشرح عملية التمثيل الضوئي بكلماتك.", "ar", "فهم"),
        ("كيف تستخدم قانون أوم لحساب شدة التيار؟", "ar", "تطبيق"),
        ("قارن بين النظامين الديمقراطي والشمولي.", "ar", "تحليل"),
        ("قيم فعالية هذه السياسة التعليمية.", "ar", "تقويم"),
        ("صمم حملة لتقليل استخدام البلاستيك.", "ar", "إبداع"),
    ]
    
    print("Ready! Testing classification...\n")
    correct = 0
    
    for i, (question, lang, expected) in enumerate(test_questions, 1):
        lang_name = "AR" if lang == 'ar' else "EN"
        print(f"[{i}/12] [{lang_name}] Testing: {question[:50]}{'...' if len(question)>50 else ''}")
        
        label, raw = classifier.classify(question, reference_guide, language=lang)
        status = "✓" if label == expected else "✗"
        if label == expected:
            correct += 1
        
        print(f"    {status} Expected: {expected} | Predicted: {label if label else 'None'}")
        if label != expected:
            print(f"    Raw: {raw[:100]}{'...' if len(raw)>100 else ''}")
        print("-" * 70)
    
    accuracy = correct / len(test_questions) * 100
    print(f"\nFinal Results: {correct}/{len(test_questions)} correct ({accuracy:.1f}%)")

if __name__ == "__main__":
    main()