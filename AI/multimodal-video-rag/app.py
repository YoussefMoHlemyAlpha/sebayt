"""Gradio UI for Video RAG System with Hallucination Detection"""

import gradio as gr
from video_rag import VideoRAG
from pathlib import Path
import json
import re
import shutil
import time
from collections import Counter
from typing import Dict, Set, Tuple

# Initialize RAG system
rag = VideoRAG(vlm_model="qwen3-vl:4b", llm_model="gemma3:4b")

# Directory for uploaded videos
VIDEOS_DIR = Path("Videos")
VIDEOS_DIR.mkdir(exist_ok=True)

def get_indexed_videos():
    """Get list of available indexed videos."""
    indexed = {}
    for json_file in Path(".").glob("*_index.json"):
        if json_file.name != "video_index.json":
            # Extract video name from index filename
            video_name = json_file.stem.replace("_index", "").replace("_", " ").title()
            indexed[video_name] = str(json_file)
    
    # Add default videos
    if Path("video_index.json").exists():
        indexed["Machine Learning vs Deep Learning"] = "video_index.json"
    if Path("rag_finetuning_index.json").exists():
        indexed["RAG vs Fine-tuning"] = "rag_finetuning_index.json"
    
    return indexed

INDEXED_VIDEOS = get_indexed_videos()

def upload_and_index_video(video_file) -> Tuple[str, gr.Dropdown]:
    """Upload and index a new video."""
    if video_file is None:
        return "⚠️ Please upload a video file.", gr.Dropdown()
    
    try:
        # Get video filename
        video_path = Path(video_file.name)
        video_name = video_path.stem
        
        # Copy to Videos directory
        dest_path = VIDEOS_DIR / video_path.name
        shutil.copy2(video_file.name, dest_path)
        
        status = f"📹 Uploaded: {video_path.name}\n\n"
        status += "� Starting indexing process...\n"
        status += "⏳ This may take 15-20 minutes depending on video length.\n\n"
        
        yield status, gr.Dropdown()
        
        # Index the video
        status += "Processing video clips...\n"
        yield status, gr.Dropdown()
        
        rag_indexer = VideoRAG(vlm_model="qwen3-vl:4b", llm_model="gemma3:4b")
        rag_indexer.index_video(str(dest_path))
        
        # Save index
        index_filename = f"{video_name.lower().replace(' ', '_')}_index.json"
        rag_indexer.save_index(index_filename)
        
        # Update indexed videos list
        global INDEXED_VIDEOS
        INDEXED_VIDEOS = get_indexed_videos()
        
        status += f"\n✓ Indexing complete!\n"
        status += f"✓ Index saved to: {index_filename}\n"
        status += f"✓ Video '{video_name}' is now available for querying."
        
        # Return updated dropdown
        updated_dropdown = gr.Dropdown(
            choices=list(INDEXED_VIDEOS.keys()),
            value=video_name.replace('_', ' ').title(),
            label="📹 Select Video"
        )
        
        return status, updated_dropdown
        
    except Exception as e:
        return f"❌ Error: {str(e)}", gr.Dropdown()

def load_video_index(video_name):
    """Load the selected video index."""
    if not video_name:
        return "⚠️ Please select a video."
    
    # Refresh indexed videos list
    global INDEXED_VIDEOS
    INDEXED_VIDEOS = get_indexed_videos()
    
    if video_name not in INDEXED_VIDEOS:
        return "❌ Video not found. Please upload and index it first."
    
    index_path = INDEXED_VIDEOS[video_name]
    
    if not Path(index_path).exists():
        return f"❌ Index file not found: {index_path}\nPlease index this video first."
    
    try:
        rag.load_index(index_path)
        num_clips = len(rag.clip_index)
        return f"✓ Loaded '{video_name}' successfully!\n📊 Total clips: {num_clips}\n\n💬 You can now ask questions about this video."
    except Exception as e:
        return f"❌ Error loading index: {str(e)}"

def preprocess_text(text: str) -> Set[str]:
    """Convert text to set of normalized words."""
    text = text.lower()
    text = re.sub(r'[^\w\s]', ' ', text)
    words = text.split()
    words = [w for w in words if len(w) > 2]
    return set(words)

def get_word_list(text: str) -> list:
    """Get list of words for counting."""
    text = text.lower()
    text = re.sub(r'[^\w\s]', ' ', text)
    words = text.split()
    words = [w for w in words if len(w) > 2]
    return words

def calculate_hallucination_metrics(query: str, response: str, relevant_clips: list) -> Dict:
    """Calculate hallucination rate for the response."""
    # Collect source text
    source_text = ""
    for clip in relevant_clips:
        source_text += " " + clip.get('caption', '')
        source_text += " " + clip.get('transcript', '')
    
    # Get word sets
    response_words_set = preprocess_text(response)
    source_words_set = preprocess_text(source_text)
    response_words_list = get_word_list(response)
    
    # Calculate metrics
    hallucinated_words = response_words_set - source_words_set
    overlapping_words = response_words_set & source_words_set
    
    total_unique_words = len(response_words_set)
    num_hallucinated = len(hallucinated_words)
    num_overlapping = len(overlapping_words)
    
    hallucination_rate = (num_hallucinated / total_unique_words * 100) if total_unique_words > 0 else 0
    accuracy_rate = (num_overlapping / total_unique_words * 100) if total_unique_words > 0 else 0
    
    return {
        'hallucination_rate': hallucination_rate,
        'accuracy_rate': accuracy_rate,
        'total_unique_words': total_unique_words,
        'hallucinated_count': num_hallucinated,
        'verified_count': num_overlapping
    }

def format_metrics_display(metrics: Dict) -> str:
    """Format hallucination metrics for display."""
    rate = metrics['hallucination_rate']
    
    # Determine status
    if rate < 10:
        status = "🟢 EXCELLENT"
        color = "#28a745"
    elif rate < 20:
        status = "🟡 GOOD"
        color = "#ffc107"
    elif rate < 30:
        status = "🟠 MODERATE"
        color = "#fd7e14"
    else:
        status = "🔴 HIGH"
        color = "#dc3545"
    
    display = f"""
### 📊 Hallucination Analysis

**Status:** {status}

**Metrics:**
- Hallucination Rate: **{rate:.1f}%**
- Accuracy Rate: **{metrics['accuracy_rate']:.1f}%**
- Total Unique Words: {metrics['total_unique_words']}
- Verified Words (in source): {metrics['verified_count']}
- Hallucinated Words (not in source): {metrics['hallucinated_count']}

**Formula:** `Hallucination Rate = |Words in Response - Words in Source| / |Words in Response|`
"""
    return display

def query_video(video_name, question):
    """Query the selected video with hallucination detection."""
    if not question.strip():
        return "⚠️ Please enter a question.", ""
    
    if video_name not in INDEXED_VIDEOS:
        return "❌ Please select a video first.", ""
    
    index_path = INDEXED_VIDEOS[video_name]
    
    if not Path(index_path).exists():
        return f"❌ Video not indexed yet. Please index '{video_name}' first.", ""
    
    try:
        # Load index if not already loaded
        if not rag.clip_index or rag.clip_index[0].get('path', '').find(video_name.lower().replace(' ', '_')) == -1:
            rag.load_index(index_path)
        
        # Get relevant clips for hallucination detection
        relevant_clips = rag.retrieve_relevant_clips(question, top_k=3)
        
        # Generate answer
        answer = rag.generate_answer(question)
        
        # Calculate hallucination metrics
        metrics = calculate_hallucination_metrics(question, answer, relevant_clips)
        metrics_display = format_metrics_display(metrics)
        
        return answer, metrics_display
    except Exception as e:
        return f"❌ Error: {str(e)}", ""

# Create Gradio interface
with gr.Blocks(title="Video RAG System", theme=gr.themes.Soft()) as demo:
    gr.Markdown(
        """
        # 🎥 Video RAG System
        ### Ask questions about indexed videos using AI
        
        Upload a new video or select an existing one to query!
        """
    )
    
    with gr.Row():
        with gr.Column(scale=1):
            gr.Markdown("### 📤 Upload New Video")
            
            video_upload = gr.File(
                label="Upload Video File",
                file_types=["video"],
                type="filepath"
            )
            
            upload_btn = gr.Button("� Upload & Index Video", variant="secondary")
            
            upload_status = gr.Textbox(
                label="Upload Status",
                lines=6,
                interactive=False,
                placeholder="Upload a video to index it..."
            )
            
            gr.Markdown("---")
            gr.Markdown("### � Select Indexed Video")
            
            video_dropdown = gr.Dropdown(
                choices=list(INDEXED_VIDEOS.keys()),
                label="📹 Select Video",
                value=list(INDEXED_VIDEOS.keys())[0] if INDEXED_VIDEOS else None
            )
            
            load_btn = gr.Button("🔄 Load Video Index", variant="primary")
            
            status_box = gr.Textbox(
                label="📊 Status",
                lines=4,
                interactive=False,
                placeholder="Select a video and click 'Load Video Index'"
            )
            
            gr.Markdown(
                """
                ### 💡 Example Questions:
                - What is the main topic?
                - Explain the key concepts
                - What are the differences mentioned?
                - Summarize the video content
                """
            )
        
        with gr.Column(scale=2):
            question_box = gr.Textbox(
                label="❓ Your Question",
                placeholder="Ask a question about the video...",
                lines=3
            )
            
            submit_btn = gr.Button("🚀 Get Answer", variant="primary", size="lg")
            
            answer_box = gr.Textbox(
                label="💬 Answer",
                lines=10,
                interactive=False,
                placeholder="Your answer will appear here..."
            )
            
            metrics_box = gr.Markdown(
                label="📊 Hallucination Metrics",
                value="Hallucination metrics will appear here after generating an answer..."
            )
            
            gr.Markdown(
                """
                ---
                **Note:** The first query may take a few seconds as models load into memory.
                Hallucination detection analyzes word overlap between the response and source video content.
                """
            )
    
    # Event handlers
    upload_btn.click(
        fn=upload_and_index_video,
        inputs=[video_upload],
        outputs=[upload_status, video_dropdown]
    )
    
    load_btn.click(
        fn=load_video_index,
        inputs=[video_dropdown],
        outputs=[status_box]
    )
    
    submit_btn.click(
        fn=query_video,
        inputs=[video_dropdown, question_box],
        outputs=[answer_box, metrics_box]
    )
    
    # Allow Enter key to submit
    question_box.submit(
        fn=query_video,
        inputs=[video_dropdown, question_box],
        outputs=[answer_box, metrics_box]
    )

if __name__ == "__main__":
    demo.launch(share=False, server_name="0.0.0.0", server_port=7860)
