# Bloom's Taxonomy Question Classifier

AI-powered tool to classify educational questions into Bloom's Taxonomy levels using Qwen3 4B model via Ollama.

## Features

- 📄 **PDF Upload**: Extract and classify questions from PDF files
- ✏️ **Single Question**: Classify individual questions
- 🌍 **Bilingual Support**: English and Arabic
- 🎯 **6 Bloom Levels**: Remembering, Understanding, Applying, Analyzing, Evaluating, Creating
- 📊 **Detailed Results**: Export results as CSV/Excel

## Installation

### Prerequisites
- Python 3.10+
- Ollama installed with qwen3:4b model

### Setup

1. Install Python dependencies:
```bash
pip install -r requirements.txt
```

2. Make sure Ollama is running with qwen3:4b:
```bash
ollama list  # Check if qwen3:4b is installed
ollama pull qwen3:4b  # If not installed
```

## Usage

### Run the Gradio Web Interface

```bash
python app.py
```

Then open your browser to: http://127.0.0.1:7860

### Run Tests

```bash
python test.py
```

## Project Structure

```
bloom classification/
├── app.py                     # Gradio web interface
├── classifier.py              # Main classifier class
├── prompt.py                  # Prompt builder
├── test.py                    # Test suite
├── bloom_reference.md.txt     # Bloom's Taxonomy reference
├── requirements.txt           # Python dependencies
└── README.md                  # This file
```

## How It Works

1. **Question Extraction**: PDF files are parsed to extract questions using regex patterns
2. **Language Detection**: Automatically detects English or Arabic
3. **Classification**: Uses Qwen3 4B model with Bloom's Taxonomy reference guide
4. **Result Parsing**: Extracts classification with diacritic normalization for Arabic

## Bloom's Taxonomy Levels

| Level | English | Arabic | Description |
|-------|---------|--------|-------------|
| 1 | Remembering | تذكر | Recall facts from memory |
| 2 | Understanding | فهم | Explain meaning and concepts |
| 3 | Applying | تطبيق | Use knowledge in new situations |
| 4 | Analyzing | تحليل | Break down and examine relationships |
| 5 | Evaluating | تقويم | Make judgments with criteria |
| 6 | Creating | إبداع | Generate something new |

## Performance

- **Accuracy**: 91.7%+ on test dataset
- **Processing Time**: 10-60 seconds per question
- **Model Size**: 3.4 GB (qwen3:4b)
- **Languages**: English, Arabic

## Technical Details

- **Model**: Qwen3 4B via Ollama
- **Framework**: Gradio for UI
- **PDF Processing**: PyPDF2
- **Timeout**: 120 seconds per question
- **Context Window**: ~8K tokens

## Troubleshooting

### Ollama Connection Error
```bash
# Make sure Ollama is running
ollama serve
```

### Timeout Issues
- Large PDFs may take longer to process
- Increase timeout in classifier.py if needed

### Question Extraction Issues
- Ensure PDF has selectable text (not scanned images)
- Questions should end with "?" or "؟"

## License

MIT License

## Author

Youssef Helmy
