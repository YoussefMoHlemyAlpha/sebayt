import json
from langchain_ollama import ChatOllama
from engine.generator import generate_graph_quiz

def run_diagnostic():
    print("🔋 Initializing models...")
    quiz_llm = ChatOllama(
        model="gemma3-gpu",
        temperature=0,
        num_ctx=4096,
        timeout=60
    )
    critic_llm = ChatOllama(
        model="llama3.2-gpu",
        temperature=0,
        num_ctx=4096,
        timeout=60
    )
    
    lesson_name = "KBAI_W06_Knowledge Representation_Saleh_PPT"
    n = 8
    
    print(f"🎬 Running generate_graph_quiz for lesson '{lesson_name}' requesting {n} questions...")
    result = generate_graph_quiz(
        quiz_llm,
        lesson_name,
        n,
        critic_llm=critic_llm,
        enable_metrics=True
    )
    
    # Handle return value
    if isinstance(result, tuple):
        quiz, _ = result
    else:
        quiz = result
        
    print(f"\n📊 Diagnostic Results: Received {len(quiz)} questions total.")
    
    for i, q in enumerate(quiz):
        print(f"\n--- Question {i+1} [{q.get('bloom_level', 'Unknown')}] ---")
        print(f"Q: {q.get('question')}")
        print(f"Options:")
        for idx, opt in enumerate(q.get('options', [])):
            marker = "🟢" if idx == q.get('correct_index') else "⚪"
            print(f"  {idx}. {marker} {opt}")
        print(f"Groundedness: {q.get('metrics', {}).get('groundedness', 0.0):.1%}")
        print(f"Hallucination Rate: {q.get('metrics', {}).get('hallucination_rate', 0.0):.1%}")
        print(f"Source Fact: {q.get('source_fact')}")

if __name__ == '__main__':
    run_diagnostic()
