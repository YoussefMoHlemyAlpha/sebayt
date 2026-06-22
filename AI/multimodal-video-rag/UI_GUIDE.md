# Video RAG UI Guide

## Running the Gradio Interface

1. **Start the UI:**
   ```bash
   python app.py
   ```

2. **Access the interface:**
   - Open your browser and go to: `http://localhost:7860`
   - Or use the URL shown in the terminal

## How to Use

### Step 1: Select a Video
- Choose from the dropdown menu:
  - "Machine Learning vs Deep Learning" (already indexed)
  - "RAG vs Fine-tuning" (will be indexed after current process finishes)

### Step 2: Load Video Index
- Click the "🔄 Load Video Index" button
- Wait for the status message confirming the video is loaded

### Step 3: Ask Questions
- Type your question in the text box
- Click "🚀 Get Answer" or press Enter
- Wait for the AI to generate an answer based on the video content

## Example Questions

### For "Machine Learning vs Deep Learning":
- What is the difference between Machine Learning and Deep Learning?
- What are neural networks?
- Explain the hierarchy of AI, ML, and DL

### For "RAG vs Fine-tuning":
- What is RAG?
- What is fine-tuning?
- When should I use RAG vs fine-tuning?
- What are the advantages of each approach?

## Features

- 📹 Select from multiple indexed videos
- 💬 Natural language question answering
- 🎯 Context-aware responses based on video content
- 🚀 Fast inference with CUDA GPU acceleration
- 📊 Real-time status updates

## Notes

- The first query may take a few seconds as models load into memory
- Make sure the video is indexed before querying
- You can ask follow-up questions about the same video
- The system uses FAISS for fast semantic search across video clips
