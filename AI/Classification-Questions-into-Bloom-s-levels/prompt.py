def build_bloom_prompt(question, reference_guide, language='auto'):
    """
    Build optimized prompt for Bloom's classification.
    
    Args:
        question: str - The question to classify
        reference_guide: str - Your bloom_reference.md content
        language: 'en', 'ar', or 'auto'
    
    Returns:
        str: Final prompt ready for the model
    """
    # Auto-detect language
    if language == 'auto':
        language = 'ar' if any('\u0600' <= c <= '\u06FF' for c in question) else 'en'
    
    # Valid labels in target language
    labels = {
        'en': ["Remembering", "Understanding", "Applying", "Analyzing", "Evaluating", "Creating"],
        'ar': ["تذكر", "فهم", "تطبيق", "تحليل", "تقويم", "إبداع"]
    }
    
    # Few-shot examples (2 per language for speed)
    examples = {
        'en': [
            ("What is the capital of France?", "Remembering"),
            ("Design a sustainable city.", "Creating"),
        ],
        'ar': [
            ("ما هي عاصمة مصر؟", "تذكر"),
            ("صمم مدينة مستدامة.", "إبداع"),
        ]
    }
    
    # Format examples
    examples_text = "\n".join([f"Q: {q}\nA: {label}" for q, label in examples[language]])
    
    # Strict output instructions
    instructions = {
        'en': f"Answer with EXACTLY ONE WORD from: {', '.join(labels['en'])}",
        'ar': f"أجب بكلمة واحدة فقط من: {', '.join(labels['ar'])}"
    }
    
    # Assemble final prompt
    prompt = f"""You are an expert in Bloom's Taxonomy classification.

Reference Guide:
{reference_guide}

Examples:
{examples_text}

Question: {question}

{instructions[language]}

Answer:"""
    
    return prompt