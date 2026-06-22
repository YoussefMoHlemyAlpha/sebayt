import json
from pathlib import Path
from typing import List, Dict, Any
import subprocess
import cv2
import numpy as np
from transformers import AutoModelForSpeechSeq2Seq, AutoProcessor, pipeline
import torch
import requests
import base64
from sentence_transformers import SentenceTransformer
import faiss

class VideoRAG:
    """Video Retrieval-Augmented Generation system with FAISS vector search."""
    
    def __init__(self, vlm_model: str = "qwen3-vl:4b", llm_model: str = "gemma3:4b"):
        self.vlm_model = vlm_model
        self.llm_model = llm_model
        self.clip_index = []
        self.faiss_index = None
        
        # Initialize Distil-Whisper with CUDA optimization
        print("Loading Distil-Whisper model...")
        self.device = "cuda:0" if torch.cuda.is_available() else "cpu"
        torch_dtype = torch.float16 if torch.cuda.is_available() else torch.float32
        
        if torch.cuda.is_available():
            print(f"✓ CUDA available: {torch.cuda.get_device_name(0)}")
            print(f"✓ GPU Memory: {torch.cuda.get_device_properties(0).total_memory / 1e9:.2f} GB")
        else:
            print("⚠ CUDA not available, using CPU (slower)")
        
        model_id = "distil-whisper/distil-large-v3"
        model = AutoModelForSpeechSeq2Seq.from_pretrained(
            model_id, torch_dtype=torch_dtype, low_cpu_mem_usage=True, use_safetensors=True
        )
        model.to(self.device)
        
        processor = AutoProcessor.from_pretrained(model_id)
        
        self.whisper_pipe = pipeline(
            "automatic-speech-recognition",
            model=model,
            tokenizer=processor.tokenizer,
            feature_extractor=processor.feature_extractor,
            max_new_tokens=128,
            torch_dtype=torch_dtype,
            device=self.device,
            batch_size=8 if torch.cuda.is_available() else 1,  # Batch processing on GPU
        )
        
        # Initialize sentence transformer for embeddings with CUDA
        print("Loading embedding model...")
        self.embedding_model = SentenceTransformer('all-MiniLM-L6-v2', device=self.device)
        
        # Ollama API endpoint
        self.ollama_url = "http://localhost:11434/api/generate"
        
        print("Initialization complete")
    
    def segment_video(self, video_path: str, clip_duration: int = 30) -> List[Dict]:
        """Segment video into clips using ffmpeg with hardware acceleration."""
        clips = []
        output_dir = Path("temp_clips")
        output_dir.mkdir(exist_ok=True)
        
        # Get video duration
        cap = cv2.VideoCapture(video_path)
        fps = cap.get(cv2.CAP_PROP_FPS)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        duration = frame_count / fps
        cap.release()
        
        # Segment video with hardware acceleration
        num_clips = int(np.ceil(duration / clip_duration))
        
        for i in range(num_clips):
            start_time = i * clip_duration
            output_path = output_dir / f"clip_{i:04d}.mp4"
            
            # Try NVIDIA hardware acceleration first, fallback to CPU
            cmd = [
                'ffmpeg', '-hwaccel', 'cuda', '-hwaccel_output_format', 'cuda',
                '-i', video_path,
                '-ss', str(start_time),
                '-t', str(clip_duration),
                '-c:v', 'h264_nvenc',  # NVIDIA encoder
                '-c:a', 'copy',
                '-y',
                str(output_path)
            ]
            
            result = subprocess.run(cmd, capture_output=True)
            
            # Fallback to CPU if GPU encoding fails
            if result.returncode != 0:
                cmd = [
                    'ffmpeg', '-i', video_path,
                    '-ss', str(start_time),
                    '-t', str(clip_duration),
                    '-c', 'copy',
                    '-y',
                    str(output_path)
                ]
                subprocess.run(cmd, capture_output=True, check=True)
            
            clips.append({
                'clip_id': i,
                'path': str(output_path),
                'start_time': start_time,
                'duration': min(clip_duration, duration - start_time)
            })
        
        return clips
    
    def extract_frames(self, clip_path: str, k: int = 5) -> List[str]:
        """Extract k evenly-spaced frames from a video clip."""
        cap = cv2.VideoCapture(clip_path)
        frame_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
        
        if frame_count == 0:
            cap.release()
            return []
        
        # Calculate frame indices
        indices = np.linspace(0, frame_count - 1, k, dtype=int)
        
        frames = []
        output_dir = Path("temp_frames")
        output_dir.mkdir(exist_ok=True)
        
        for idx in indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, idx)
            ret, frame = cap.read()
            
            if ret:
                frame_path = output_dir / f"frame_{Path(clip_path).stem}_{idx}.jpg"
                cv2.imwrite(str(frame_path), frame)
                frames.append(str(frame_path))
        
        cap.release()
        return frames
    
    def extract_audio_transcript(self, clip_path: str) -> str:
        """Extract and transcribe audio from video clip using Distil-Whisper with GPU."""
        # Extract audio using ffmpeg
        audio_path = Path("temp_audio") / f"{Path(clip_path).stem}.wav"
        audio_path.parent.mkdir(exist_ok=True)
        
        cmd = [
            'ffmpeg', '-i', clip_path,
            '-vn', '-acodec', 'pcm_s16le',
            '-ar', '16000', '-ac', '1',
            '-y', str(audio_path)
        ]
        
        subprocess.run(cmd, capture_output=True, check=True)
        
        # Transcribe with Distil-Whisper (automatically uses GPU if available)
        with torch.cuda.amp.autocast() if torch.cuda.is_available() else torch.no_grad():
            result = self.whisper_pipe(str(audio_path))
            transcript = result["text"]
        
        return transcript
    
    def generate_clip_caption(self, frames: List[str], transcript: str) -> str:
        """Generate unified description using VLM."""
        prompt = f"""Describe what is shown in this video clip. Combine the visual content from the frames with the audio transcript.

Frames: {len(frames)} frames
Audio: "{transcript}"

Write a clear, direct description of the content. Do NOT use phrases like:
- "Based on the audio transcript"
- "The video shows"
- "According to"
- "The frames display"
- "However, the video does not"

Just describe what's happening and what's being explained. Write as if you're summarizing the content directly.

Description:"""
        
        # TODO: Call VLM API with frames and prompt
        caption = self._call_vlm(frames, prompt)
        return caption
    
    def _create_chunk_text(self, clip: Dict) -> str:
        """Combine caption and transcript into searchable text."""
        caption = clip.get('caption', '')
        transcript = clip.get('transcript', '')
        return f"Caption: {caption}\n\nTranscript: {transcript}"
    
    def _build_faiss_index(self):
        """Build FAISS index from clip embeddings with GPU acceleration."""
        if not self.clip_index:
            return
        
        print("Building FAISS vector index...")
        
        # Create text chunks from clips
        texts = [self._create_chunk_text(clip) for clip in self.clip_index]
        
        # Generate embeddings with batch processing
        batch_size = 32 if torch.cuda.is_available() else 8
        embeddings = self.embedding_model.encode(
            texts, 
            show_progress_bar=True,
            batch_size=batch_size,
            convert_to_numpy=True
        )
        embeddings = np.array(embeddings).astype('float32')
        
        # Normalize for cosine similarity
        faiss.normalize_L2(embeddings)
        
        # Create FAISS index
        dimension = embeddings.shape[1]
        self.faiss_index = faiss.IndexFlatIP(dimension)
        self.faiss_index.add(embeddings)
        
        print(f"✓ FAISS index built with {len(self.clip_index)} clips")
    
    def index_video(self, video_path: str):
        """Complete indexing pipeline for a video."""
        print(f"Indexing video: {video_path}")
        
        # Segment video into clips
        clips = self.segment_video(video_path)
        
        for i, clip in enumerate(clips):
            print(f"Processing clip {i+1}/{len(clips)}")
            
            # Extract frames and transcript
            frames = self.extract_frames(clip['path'], k=5)
            transcript = self.extract_audio_transcript(clip['path'])
            
            # Generate caption
            caption = self.generate_clip_caption(frames, transcript)
            
            # Store in index
            self.clip_index.append({
                'clip_id': i,
                'path': clip['path'],
                'caption': caption,
                'transcript': transcript,
                'frames': frames
            })
        
        # Build FAISS index after all clips are processed
        self._build_faiss_index()
        
        print("Indexing complete")
    
    def retrieve_relevant_clips(self, query: str, top_k: int = 3) -> List[Dict]:
        """Retrieve most relevant clips using FAISS cosine similarity."""
        if not self.faiss_index or not self.clip_index:
            return []
        
        # Encode query
        query_embedding = self.embedding_model.encode([query])
        query_embedding = np.array(query_embedding).astype('float32')
        
        # Normalize for cosine similarity
        faiss.normalize_L2(query_embedding)
        
        # Search FAISS index
        similarities, indices = self.faiss_index.search(query_embedding, top_k)
        
        # Return relevant clips with similarity scores
        relevant_clips = []
        for idx, score in zip(indices[0], similarities[0]):
            if idx < len(self.clip_index):
                clip = self.clip_index[idx].copy()
                clip['similarity_score'] = float(score)
                relevant_clips.append(clip)
        
        return relevant_clips
    
    def extract_query_keywords(self, query: str) -> List[str]:
        """Extract keywords from user query."""
        prompt = f"Identify the core scientific keywords and visual objects needed to answer this query: '{query}'."
        
        response = self._call_llm(prompt)
        # Parse keywords from response
        keywords = response.strip().split(',')
        return [k.strip() for k in keywords]
    
    def generate_answer(self, query: str) -> str:
        """Generate final answer using retrieved context."""
        # Extract keywords
        keywords = self.extract_query_keywords(query)
        
        # Retrieve relevant clips
        relevant_clips = self.retrieve_relevant_clips(query, top_k=3)
        
        # Re-analyze with higher detail (k=15 frames)
        detailed_captions = []
        for clip in relevant_clips:
            frames = self.extract_frames(clip['path'], k=15)
            detailed_caption = self.generate_clip_caption(frames, clip['transcript'])
            detailed_captions.append(detailed_caption)
        
        # Merge context
        merged_context = "\n\n".join([c['caption'] for c in relevant_clips])
        detailed_evidence = "\n\n".join(detailed_captions)
        
        # Generate final response
        prompt = f"""Answer the following question directly and confidently using the information provided below.

Information:
{merged_context}

{detailed_evidence}

Question: {query}

Instructions: 
- Answer as if you're an expert explaining the topic
- Be direct and confident - don't use phrases like "the video describes", "it explains", "the presenter says", "according to", "based on"
- Don't mention sources or references
- Write in a clear, authoritative tone
- If you don't have the information, simply say "I don't have information about that."
- Keep your answer focused and concise

Answer:"""
        
        answer = self._call_llm(prompt)
        
        # Post-process to remove any remaining meta-references
        answer = self._clean_meta_references(answer)
        
        return answer
    
    def _clean_meta_references(self, text: str) -> str:
        """Remove meta-references to sources from the text."""
        import re
        
        # Patterns to remove
        patterns = [
            r'Based (?:solely )?on (?:the )?(?:provided )?(?:audio transcript|video|frames|captions?|context|information)(?:[,\s]+and[^,\.]+)?[,\s]*',
            r'According to (?:the )?(?:audio transcript|video|frames|captions?|transcript)[,\s]*',
            r'The (?:video|audio|transcript|frames?|captions?) (?:shows?|describes?|explains?|states?|highlights?|demonstrates?|illustrates?)[,\s]+',
            r'(?:In|From) (?:the )?(?:video|audio|transcript|frames?|captions?)[,\s]+',
            r'(?:the )?(?:absence of|lack of) (?:any )?(?:visual frames?|audio)[,\s]*',
            r'However, (?:the )?(?:video|audio|transcript) does not (?:elaborate|detail|explain|mention)[^\.]+\.',
            r'The (?:video|audio|transcript) (?:does not|doesn\'t) (?:elaborate|detail|explain|mention)[^\.]+\.',
            r'Specifically, (?:the )?(?:audio|video|transcript) (?:highlights?|mentions?|states?)[,\s]+',
            r'Essentially, (?:the )?(?:audio|video|transcript)[,\s]+',
        ]
        
        for pattern in patterns:
            text = re.sub(pattern, '', text, flags=re.IGNORECASE)
        
        # Clean up any double spaces or awkward punctuation
        text = re.sub(r'\s+', ' ', text)
        text = re.sub(r'\s+([,\.])', r'\1', text)
        text = text.strip()
        
        # Capitalize first letter if needed
        if text and text[0].islower():
            text = text[0].upper() + text[1:]
        
        return text
    
    def _call_vlm(self, frames: List[str], prompt: str) -> str:
        """Call MiniCPM-V quantized via Ollama API."""
        # Encode frames as base64
        encoded_frames = []
        for frame_path in frames:
            with open(frame_path, 'rb') as f:
                img_data = f.read()
                encoded = base64.b64encode(img_data).decode('utf-8')
                encoded_frames.append(encoded)
        
        # Call Ollama with MiniCPM-V
        payload = {
            "model": self.vlm_model,
            "prompt": prompt,
            "images": encoded_frames,
            "stream": False
        }
        
        response = requests.post(self.ollama_url, json=payload)
        
        if response.status_code == 200:
            return response.json()["response"]
        else:
            return f"Error calling VLM: {response.status_code}"
    
    def _call_llm(self, prompt: str) -> str:
        """Call Llama 3.2 via Ollama API."""
        payload = {
            "model": self.llm_model,
            "prompt": prompt,
            "stream": False
        }
        
        response = requests.post(self.ollama_url, json=payload)
        
        if response.status_code == 200:
            return response.json()["response"]
        else:
            return f"Error calling LLM: {response.status_code}"
    

    
    def save_index(self, output_path: str):
        """Save index and FAISS to disk."""
        data = {
            'clip_index': self.clip_index
        }
        
        # Save JSON index
        with open(output_path, 'w') as f:
            json.dump(data, f, indent=2)
        
        # Save FAISS index
        if self.faiss_index:
            faiss_path = output_path.replace('.json', '.faiss')
            faiss.write_index(self.faiss_index, faiss_path)
            print(f"✓ FAISS index saved to {faiss_path}")
    
    def load_index(self, input_path: str):
        """Load index and FAISS from disk."""
        # Load JSON index
        with open(input_path, 'r') as f:
            data = json.load(f)
        self.clip_index = data['clip_index']
        
        # Load FAISS index
        faiss_path = input_path.replace('.json', '.faiss')
        if Path(faiss_path).exists():
            self.faiss_index = faiss.read_index(faiss_path)
            print(f"✓ FAISS index loaded from {faiss_path}")
        else:
            print("⚠ FAISS index not found, rebuilding...")
            self._build_faiss_index()
