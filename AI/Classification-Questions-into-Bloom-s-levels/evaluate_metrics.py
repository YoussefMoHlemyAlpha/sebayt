import time
import os
import re
import pandas as pd
from classifier import QwenBloomClassifier

# Align the 6 standard Bloom levels
BLOOM_LEVELS_EN = ["Remembering", "Understanding", "Applying", "Analyzing", "Evaluating", "Creating"]
BLOOM_LEVELS_AR = ["تذكر", "فهم", "تطبيق", "تحليل", "تقويم", "إبداع"]

# Mapping Arabic labels to English for unified multi-lingual metrics
AR_TO_EN_MAP = dict(zip(BLOOM_LEVELS_AR, BLOOM_LEVELS_EN))

def get_unified_label(label):
    """Normalize and map Arabic labels to English for combined metrics"""
    if not label:
        return "Unknown"
    return AR_TO_EN_MAP.get(label, label)

def calculate_precision_recall_f1(tp, fp, fn):
    """Calculate precision, recall, and F1-score with safe division"""
    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = 2 * (precision * recall) / (precision + recall) if (precision + recall) > 0 else 0.0
    return precision, recall, f1

def main():
    print("=" * 75)
    print("   📚 BLOOM'S TAXONOMY QUESTION CLASSIFIER - METRIC EVALUATION SUITE   ")
    print("=" * 75)
    
    # 1. Load Reference Guide
    ref_path = 'bloom_reference.md.txt'
    if not os.path.exists(ref_path):
        print(f"Error: Reference guide not found at '{ref_path}'")
        return
        
    with open(ref_path, 'r', encoding='utf-8') as f:
        reference_guide = f.read()

    # 2. Initialize classifier
    print("Initializing QwenBloomClassifier with qwen3:4b via Ollama...")
    classifier = QwenBloomClassifier(model_name="qwen3:4b")
    
    # 3. Comprehensive Evaluation Dataset (24 Questions - 4 per level: 2 EN, 2 AR)
    eval_dataset = [
        # --- Level 1: Remembering ---
        {"question": "What is the capital of Egypt?", "lang": "en", "expected": "Remembering"},
        {"question": "Define the term 'photosynthesis' in a single sentence.", "lang": "en", "expected": "Remembering"},
        {"question": "ما هي عاصمة المملكة العربية السعودية؟", "lang": "ar", "expected": "تذكر"},
        {"question": "اذكر قانون أوم للكهرباء بالتفصيل.", "lang": "ar", "expected": "تذكر"},
        
        # --- Level 2: Understanding ---
        {"question": "Explain photosynthesis in your own words.", "lang": "en", "expected": "Understanding"},
        {"question": "Summarize the main differences between plant and animal cells.", "lang": "en", "expected": "Understanding"},
        {"question": "اشرح عملية التمثيل الضوئي بكلماتك.", "lang": "ar", "expected": "فهم"},
        {"question": "فسر لماذا تشرق الشمس من الشرق وتغرب من الغرب.", "lang": "ar", "expected": "فهم"},
        
        # --- Level 3: Applying ---
        {"question": "How do you use Ohm's law to calculate current?", "lang": "en", "expected": "Applying"},
        {"question": "Apply Newton's second law to find the acceleration of a 5kg block pulled by a 10N force.", "lang": "en", "expected": "Applying"},
        {"question": "كيف تستخدم قانون أوم لحساب شدة التيار؟", "lang": "ar", "expected": "تطبيق"},
        {"question": "احسب المساحة الكلية لغرفة مستطيلة طولها 5 أمتار وعرضها 4 أمتار.", "lang": "ar", "expected": "تطبيق"},
        
        # --- Level 4: Analyzing ---
        {"question": "Compare democratic and authoritarian systems.", "lang": "en", "expected": "Analyzing"},
        {"question": "Analyze the components of water and explain how hydrogen and oxygen bonds form.", "lang": "en", "expected": "Analyzing"},
        {"question": "قارن بين النظامين الديمقراطي والشمولي.", "lang": "ar", "expected": "تحليل"},
        {"question": "حلل الأسباب الرئيسية التي أدت إلى اندلاع الحرب العالمية الأولى.", "lang": "ar", "expected": "تحليل"},
        
        # --- Level 5: Evaluating ---
        {"question": "Evaluate the effectiveness of this education policy.", "lang": "en", "expected": "Evaluating"},
        {"question": "Critique the argument presented in the article regarding global warming.", "lang": "en", "expected": "Evaluating"},
        {"question": "قيم فعالية هذه السياسة التعليمية.", "lang": "ar", "expected": "تقويم"},
        {"question": "ما رأيك في استخدام الطاقة النووية لتوليد الكهرباء؟ برر إجابتك.", "lang": "ar", "expected": "تقويم"},
        
        # --- Level 6: Creating ---
        {"question": "Design a campaign to reduce plastic waste.", "lang": "en", "expected": "Creating"},
        {"question": "Create a mock-up layout for an eco-friendly park.", "lang": "en", "expected": "Creating"},
        {"question": "صمم حملة لتقليل استخدام البلاستيك.", "lang": "ar", "expected": "إبداع"},
        {"question": "ابتكر فكرة جديدة لتطبيق هاتف ذكي يساعد المكفوفين.", "lang": "ar", "expected": "إبداع"}
    ]

    results = []
    total_questions = len(eval_dataset)
    print(f"Ready to run inference on {total_questions} test cases. Measuring performance metrics...")
    print("-" * 75)
    
    start_all = time.time()
    
    for idx, item in enumerate(eval_dataset, 1):
        q = item["question"]
        lang = item["lang"]
        expected_raw = item["expected"]
        expected_unified = get_unified_label(expected_raw)
        
        print(f"[{idx}/{total_questions}] [{lang.upper()}] Evaluating: '{q[:50]}...'")
        
        start_time = time.time()
        predicted_raw, raw_response = classifier.classify(q, reference_guide, language=lang)
        latency = time.time() - start_time
        
        predicted_unified = get_unified_label(predicted_raw)
        is_correct = (predicted_unified == expected_unified)
        
        print(f"      ➔ Latency: {latency:.2f}s | Expected: {expected_unified} | Predicted: {predicted_unified} | {'✓' if is_correct else '✗'}")
        
        results.append({
            "question": q,
            "language": lang,
            "expected": expected_unified,
            "predicted": predicted_unified,
            "latency": latency,
            "correct": is_correct,
            "raw_response": raw_response
        })
    
    total_duration = time.time() - start_all
    df_results = pd.DataFrame(results)
    
    # --- METRICS CALCULATIONS ---
    
    # 1. Accuracy
    accuracy = df_results["correct"].mean()
    avg_latency = df_results["latency"].mean()
    total_correct = df_results["correct"].sum()
    
    # 2. English vs Arabic Accuracy
    en_df = df_results[df_results["language"] == "en"]
    ar_df = df_results[df_results["language"] == "ar"]
    en_accuracy = en_df["correct"].mean() if len(en_df) > 0 else 0
    ar_accuracy = ar_df["correct"].mean() if len(ar_df) > 0 else 0

    # 3. Class-specific Metrics
    class_stats = {}
    for level in BLOOM_LEVELS_EN:
        tp = sum((df_results["expected"] == level) & (df_results["predicted"] == level))
        fp = sum((df_results["expected"] != level) & (df_results["predicted"] == level))
        fn = sum((df_results["expected"] == level) & (df_results["predicted"] != level))
        tn = sum((df_results["expected"] != level) & (df_results["predicted"] != level))
        
        precision, recall, f1 = calculate_precision_recall_f1(tp, fp, fn)
        
        class_stats[level] = {
            "TP": tp, "FP": fp, "FN": fn, "TN": tn,
            "Precision": precision, "Recall": recall, "F1-Score": f1
        }
        
    # 4. Macro-averages
    macro_precision = sum(stat["Precision"] for stat in class_stats.values()) / len(BLOOM_LEVELS_EN)
    macro_recall = sum(stat["Recall"] for stat in class_stats.values()) / len(BLOOM_LEVELS_EN)
    macro_f1 = sum(stat["F1-Score"] for stat in class_stats.values()) / len(BLOOM_LEVELS_EN)

    # 5. Confusion Matrix DataFrame
    confusion_data = {level: {actual: 0 for actual in BLOOM_LEVELS_EN} for level in BLOOM_LEVELS_EN}
    # Add 'Unknown' fallback column to confusion matrix if needed
    for level in BLOOM_LEVELS_EN:
        confusion_data[level]["Unknown"] = 0
        
    for _, row in df_results.iterrows():
        act = row["expected"]
        pred = row["predicted"]
        if pred not in confusion_data:
            confusion_data[pred] = {actual: 0 for actual in BLOOM_LEVELS_EN}
        if act not in confusion_data[pred]:
            confusion_data[pred][act] = 0
        confusion_data[pred][act] += 1
        
    df_confusion = pd.DataFrame(confusion_data).reindex(BLOOM_LEVELS_EN)
    df_confusion.index.name = "Actual \\ Predicted"

    # --- PRINT CLI REPORT ---
    print("\n" + "=" * 75)
    print("                           SYSTEM PERFORMANCE METRICS                      ")
    print("=" * 75)
    print(f"Total Test Cases Evaluated : {total_questions}")
    print(f"Total Correct Predictions   : {total_correct} / {total_questions}")
    print(f"Overall Accuracy            : {accuracy * 100:.2f}%")
    print(f"English Question Accuracy   : {en_accuracy * 100:.2f}% ({en_df['correct'].sum()}/{len(en_df)})")
    print(f"Arabic Question Accuracy    : {ar_accuracy * 100:.2f}% ({ar_df['correct'].sum()}/{len(ar_df)})")
    print(f"Average Inference Latency   : {avg_latency:.2f} seconds / question")
    print(f"Total Evaluation Duration   : {total_duration:.2f} seconds")
    print("-" * 75)
    
    print("\nCLASSIFICATION METRICS PER BLOOM LEVEL (UNIFIED ENGLISH/ARABIC):")
    print(f"{'Bloom Level':<18} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10} | {'TP':<4} | {'FP':<4} | {'FN':<4}")
    print("-" * 75)
    for level in BLOOM_LEVELS_EN:
        stats = class_stats[level]
        print(f"{level:<18} | {stats['Precision']:<10.2%} | {stats['Recall']:<10.2%} | {stats['F1-Score']:<10.2%} | {stats['TP']:<4} | {stats['FP']:<4} | {stats['FN']:<4}")
    print("-" * 75)
    print(f"{'MACRO AVERAGE':<18} | {macro_precision:<10.2%} | {macro_recall:<10.2%} | {macro_f1:<10.2%}")
    print("=" * 75)
    
    print("\nCONFUSION MATRIX (Actual row vs Predicted col):")
    print(df_confusion.to_string())
    print("=" * 75)

    # --- SAVE DETAILED MARKDOWN REPORT ---
    report_path = "evaluation_report.md"
    with open(report_path, "w", encoding="utf-8") as f:
        f.write("# Bloom's Taxonomy Classifier - Metrics & Evaluation Report\n\n")
        f.write("This report provides standard machine learning metrics for the question classification project running locally on **Qwen3 4B via Ollama**.\n\n")
        
        f.write("## 📊 Overall Performance Summary\n\n")
        f.write("| Metric | Value | Details |\n")
        f.write("| --- | --- | --- |\n")
        f.write(f"| **Overall Accuracy** | `{accuracy * 100:.2f}%` | {total_correct} correct out of {total_questions} |\n")
        f.write(f"| **English Accuracy** | `{en_accuracy * 100:.2f}%` | {en_df['correct'].sum()} / {len(en_df)} |\n")
        f.write(f"| **Arabic Accuracy** | `{ar_accuracy * 100:.2f}%` | {ar_df['correct'].sum()} / {len(ar_df)} |\n")
        f.write(f"| **Avg Latency** | `{avg_latency:.2f} s` | Average time taken per classification |\n")
        f.write(f"| **Macro Precision** | `{macro_precision * 100:.2f}%` | Average precision across all classes |\n")
        f.write(f"| **Macro Recall** | `{macro_recall * 100:.2f}%` | Average recall across all classes |\n")
        f.write(f"| **Macro F1-Score** | `{macro_f1 * 100:.2f}%` | Harmonic mean of Macro Precision & Recall |\n\n")
        
        f.write("## 🎯 Detailed Metrics per Bloom's Level\n\n")
        f.write("Unified analysis combining English and Arabic question samples.\n\n")
        f.write("| Bloom Level | Precision | Recall | F1-Score | True Positives (TP) | False Positives (FP) | False Negatives (FN) |\n")
        f.write("| --- | --- | --- | --- | --- | --- | --- |\n")
        for level in BLOOM_LEVELS_EN:
            stats = class_stats[level]
            f.write(f"| **{level}** | {stats['Precision']:.2%} | {stats['Recall']:.2%} | {stats['F1-Score']:.2%} | {stats['TP']} | {stats['FP']} | {stats['FN']} |\n")
        f.write(f"| **MACRO AVERAGE** | **{macro_precision:.2%}** | **{macro_recall:.2%}** | **{macro_f1:.2%}** | - | - | - |\n\n")
        
        f.write("## 🔀 Confusion Matrix\n\n")
        f.write("Use this matrix to identify classification leakages or boundary confusions between adjacent Bloom levels.\n\n")
        
        # Build Markdown Table for Confusion Matrix
        headers = ["Actual \\ Predicted"] + BLOOM_LEVELS_EN + ["Unknown"]
        f.write("| " + " | ".join(headers) + " |\n")
        f.write("| " + " | ".join(["---"] * len(headers)) + " |\n")
        for actual in BLOOM_LEVELS_EN:
            row_vals = [f"**{actual}**"]
            for pred in BLOOM_LEVELS_EN + ["Unknown"]:
                val = confusion_data.get(pred, {}).get(actual, 0)
                row_vals.append(str(val))
            f.write("| " + " | ".join(row_vals) + " |\n")
        
        f.write("\n\n## 📝 Inference Logs\n\n")
        f.write("<details>\n<summary>Click to view all 24 individual question classification logs</summary>\n\n")
        f.write("| Index | Language | Question | Expected Level | Predicted Level | Latency (s) | Correct? |\n")
        f.write("| --- | --- | --- | --- | --- | --- | --- |\n")
        for idx, row in df_results.iterrows():
            f.write(f"| {idx+1} | {row['language'].upper()} | `{row['question']}` | {row['expected']} | {row['predicted']} | {row['latency']:.2f}s | {'✓' if row['correct'] else '✗'} |\n")
        f.write("\n</details>\n")
        
    print(f"\n[Success] Detailed metrics report written to: {os.path.abspath(report_path)}")
    print("=" * 75)

if __name__ == "__main__":
    main()
