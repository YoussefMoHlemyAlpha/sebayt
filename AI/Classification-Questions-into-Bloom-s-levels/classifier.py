import subprocess
import re
import tempfile
import os
import unicodedata
from prompt import build_bloom_prompt

class QwenBloomClassifier:
    def __init__(self, model_name="qwen3:4b"):
        """Initialize Ollama model for Bloom's classification"""
        self.model_name = model_name
        
        # Valid labels for parsing
        self.valid_labels = {
            'en': ["Remembering", "Understanding", "Applying", "Analyzing", "Evaluating", "Creating"],
            'ar': ["تذكر", "فهم", "تطبيق", "تحليل", "تقويم", "إبداع"]
        }
    
    def normalize_arabic(self, text):
        """Remove Arabic diacritics for better matching"""
        # Remove diacritics (tashkeel)
        arabic_diacritics = re.compile(r'[\u064B-\u065F\u0670]')
        text = arabic_diacritics.sub('', text)
        # Also normalize common variations
        text = text.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا')
        return text
    
    def classify(self, question, reference_guide, language='auto'):
        """
        Classify question using document-augmented prompting.
        
        Returns:
            tuple: (predicted_label, raw_response)
        """
        # Build prompt
        prompt = build_bloom_prompt(question, reference_guide, language)
        
        # Detect language for label parsing
        if language == 'auto':
            language = 'ar' if any('\u0600' <= c <= '\u06FF' for c in question) else 'en'
        
        # Write prompt to temporary file
        try:
            with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', delete=False, suffix='.txt') as f:
                f.write(prompt)
                temp_file = f.name
            
            # Call Ollama via subprocess with file input (increased timeout to 120 seconds)
            result = subprocess.run(
                f'ollama run {self.model_name} < "{temp_file}"',
                capture_output=True,
                text=True,
                timeout=300,  # Increased from 60 to 300 seconds
                encoding='utf-8',
                shell=True
            )
            
            # Clean up temp file
            os.unlink(temp_file)
            
            response = result.stdout.strip()
            
            # Remove "Thinking..." and thinking process if present
            if "...done thinking." in response:
                response = response.split("...done thinking.")[-1].strip()
            
            # Normalize Arabic text for better matching
            if language == 'ar':
                response_normalized = self.normalize_arabic(response)
            else:
                response_normalized = response
            
            # Parse: extract valid label using fuzzy matching
            for label in self.valid_labels[language]:
                label_normalized = self.normalize_arabic(label) if language == 'ar' else label
                
                # Try exact match with normalization
                if re.search(r'\b' + re.escape(label_normalized) + r'\b', response_normalized, re.UNICODE | re.IGNORECASE):
                    return label, response
            
            # Fallback: case-insensitive substring search
            for label in self.valid_labels[language]:
                label_normalized = self.normalize_arabic(label) if language == 'ar' else label
                if label_normalized.lower() in response_normalized.lower():
                    return label, response
            
            # Additional fallback: check for partial matches (first 3 characters)
            if language == 'ar':
                for label in self.valid_labels[language]:
                    label_normalized = self.normalize_arabic(label)
                    if len(label_normalized) >= 3 and label_normalized[:3] in response_normalized:
                        return label, response
            
            # Last resort - check if response contains any Arabic cognitive verb
            if language == 'ar':
                # Map common response patterns to labels
                patterns = {
                    'تذكر': ['تذكر', 'استرجاع', 'حفظ', 'تذكير'],
                    'فهم': ['فهم', 'استيعاب', 'شرح', 'تفسير'],
                    'تطبيق': ['تطبيق', 'استخدام', 'تنفيذ'],
                    'تحليل': ['تحليل', 'تفكيك', 'فحص', 'دراسة'],
                    'تقويم': ['تقويم', 'تقييم', 'حكم', 'نقد'],
                    'إبداع': ['إبداع', 'ابتكار', 'تصميم', 'إنشاء', 'خلق']
                }
                
                response_lower = response_normalized.lower()
                for label, keywords in patterns.items():
                    for keyword in keywords:
                        if self.normalize_arabic(keyword) in response_lower:
                            return label, response
            
            # Last resort
            return None, response
            
        except subprocess.TimeoutExpired:
            # Clean up temp file on timeout
            if 'temp_file' in locals():
                try:
                    os.unlink(temp_file)
                except:
                    pass
            return None, "Error: Request timed out after 120 seconds"
        except Exception as e:
            return None, f"Error: {str(e)}"