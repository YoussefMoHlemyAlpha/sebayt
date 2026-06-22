# Video RAG System

Multi-modal Retrieval-Augmented Generation system for video content analysis using FAISS vector search.

## Models

- **LLM**: Gemma3 4B (via Ollama)
- **VLM**: Qwen3-VL 4B (via Ollama)
- **ASR**: Distil-Whisper Large V3
- **Embeddings**: all-MiniLM-L6-v2
- **Vector DB**: FAISS (cosine similarity)

## Setup

1. Install dependencies:
```bash
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

2. Install FFmpeg and add to PATH

3. Install Ollama and pull models:
```bash
ollama serve
ollama pull gemma3:4b
ollama pull qwen3-vl:4b
```

4. Verify setup:
```bash
python test_setup.py
```

## Usage

### Index a Video
```bash
python example_usage.py
```

### Query Interactively
```bash
python query_video.py
```

### Single Query
```bash
python quick_query.py "What are neural networks?"
```

### Detect Hallucinations
```bash
python hallucination_detector.py
```

### Rebuild FAISS Index
```bash
python rebuild_index.py
```

## How It Works

1. **Indexing**: Video → 30s clips → frames + audio → VLM captions + transcripts → embeddings → FAISS
2. **Retrieval**: Query → embedding → FAISS search → top-k clips
3. **Generation**: Retrieved clips → detailed re-analysis → LLM answer

## Files

### Core
- `video_rag.py` - Main system class
- `requirements.txt` - Python dependencies

### Scripts
- `example_usage.py` - Full indexing + query
- `query_video.py` - Interactive queries
- `quick_query.py` - Single query CLI
- `hallucination_detector.py` - Measure accuracy
- `rebuild_index.py` - Rebuild FAISS index
- `test_setup.py` - Verify installation

### Data
- `video_index.json` - Clip metadata + captions
- `video_index.faiss` - Vector embeddings
- `Videos/` - Input videos
- `temp_clips/` - Segmented clips
- `temp_frames/` - Extracted frames
- `temp_audio/` - Audio files

## Hallucination Detection

Formula: `Hallucination Rate = |Words in Response - Words in Source| / |Words in Response|`

Measures what percentage of words in the response don't appear in the source material.

## Performance

### Indexing (CPU)
- ~2-3 minutes per minute of video

### Query
- ~20-25 seconds per query

### With GPU
- Indexing: ~30 seconds per minute of video
- Query: ~5-10 seconds
