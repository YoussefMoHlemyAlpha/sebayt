"""Test GPU availability and performance"""

import torch
import sys

print("=" * 60)
print("GPU DETECTION TEST")
print("=" * 60)

# Test PyTorch CUDA
print("\n1. PyTorch CUDA:")
if torch.cuda.is_available():
    print(f"   ✓ CUDA Available")
    print(f"   ✓ Device: {torch.cuda.get_device_name(0)}")
    print(f"   ✓ CUDA Version: {torch.version.cuda}")
    print(f"   ✓ GPU Memory: {torch.cuda.get_device_properties(0).total_memory / 1e9:.2f} GB")
else:
    print("   ✗ CUDA Not Available")
    print("   Install: pip install torch --index-url https://download.pytorch.org/whl/cu121")

# Test FAISS GPU
print("\n2. FAISS GPU:")
try:
    import faiss
    num_gpus = faiss.get_num_gpus()
    if num_gpus > 0:
        print(f"   ✓ FAISS GPU Available ({num_gpus} GPU(s))")
    else:
        print("   ⚠ FAISS CPU only")
        print("   Install: pip install faiss-gpu")
except Exception as e:
    print(f"   ✗ Error: {e}")

# Test SentenceTransformers
print("\n3. SentenceTransformers:")
try:
    from sentence_transformers import SentenceTransformer
    device = "cuda" if torch.cuda.is_available() else "cpu"
    model = SentenceTransformer('all-MiniLM-L6-v2', device=device)
    print(f"   ✓ Model loaded on: {device}")
except Exception as e:
    print(f"   ✗ Error: {e}")

# Test FFmpeg NVENC
print("\n4. FFmpeg Hardware Acceleration:")
import subprocess
result = subprocess.run(['ffmpeg', '-encoders'], capture_output=True, text=True)
if 'h264_nvenc' in result.stdout:
    print("   ✓ NVIDIA h264_nvenc available")
else:
    print("   ⚠ NVIDIA encoder not available")

print("\n" + "=" * 60)
if torch.cuda.is_available():
    print("RESULT: ✓ GPU acceleration ready!")
else:
    print("RESULT: ⚠ Running on CPU (slower)")
print("=" * 60)
