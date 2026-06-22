from video_rag import VideoRAG
from pathlib import Path

print("Initializing Video RAG system...")
print("-" * 60)

# Initialize the system
rag = VideoRAG(vlm_model="qwen3-vl:4b", llm_model="gemma3:4b")

# Index the RAG vs Fine-tuning video
video_path = "Videos/RAG vs. Fine Tuning-640x360-avc1-mp4a.mp4"

if not Path(video_path).exists():
    print(f"Error: Video not found at {video_path}")
    exit(1)

print(f"\nIndexing video: {video_path}")
print("This may take 15-20 minutes...")
print("-" * 60)

rag.index_video(video_path)

# Save the index
print("\nSaving index...")
rag.save_index("rag_finetuning_index.json")
print("✓ Index saved to rag_finetuning_index.json")

print("\n" + "=" * 60)
print("Done! You can now query the indexed video.")
print("=" * 60)
