# Bloom's Taxonomy Classifier - Metrics & Evaluation Report

This report provides standard machine learning metrics for the question classification project running locally on **Qwen3 4B via Ollama**.

## 📊 Overall Performance Summary

| Metric | Value | Details |
| --- | --- | --- |
| **Overall Accuracy** | `91.67%` | 22 correct out of 24 |
| **English Accuracy** | `91.67%` | 11 / 12 |
| **Arabic Accuracy** | `91.67%` | 11 / 12 |
| **Avg Latency** | `115.81 s` | Average time taken per classification |
| **Macro Precision** | `95.83%` | Average precision across all classes |
| **Macro Recall** | `91.67%` | Average recall across all classes |
| **Macro F1-Score** | `93.45%` | Harmonic mean of Macro Precision & Recall |

## 🎯 Detailed Metrics per Bloom's Level

Unified analysis combining English and Arabic question samples.

| Bloom Level | Precision | Recall | F1-Score | True Positives (TP) | False Positives (FP) | False Negatives (FN) |
| --- | --- | --- | --- | --- | --- | --- |
| **Remembering** | 100.00% | 100.00% | 100.00% | 4 | 0 | 0 |
| **Understanding** | 100.00% | 75.00% | 85.71% | 3 | 0 | 1 |
| **Applying** | 100.00% | 100.00% | 100.00% | 4 | 0 | 0 |
| **Analyzing** | 75.00% | 75.00% | 75.00% | 3 | 1 | 1 |
| **Evaluating** | 100.00% | 100.00% | 100.00% | 4 | 0 | 0 |
| **Creating** | 100.00% | 100.00% | 100.00% | 4 | 0 | 0 |
| **MACRO AVERAGE** | **95.83%** | **91.67%** | **93.45%** | - | - | - |

## 🔀 Confusion Matrix

Use this matrix to identify classification leakages or boundary confusions between adjacent Bloom levels.

| Actual \ Predicted | Remembering | Understanding | Applying | Analyzing | Evaluating | Creating | Unknown |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Remembering** | 4 | 0 | 0 | 0 | 0 | 0 | 0 |
| **Understanding** | 0 | 3 | 0 | 1 | 0 | 0 | 0 |
| **Applying** | 0 | 0 | 4 | 0 | 0 | 0 | 0 |
| **Analyzing** | 0 | 0 | 0 | 3 | 0 | 0 | 1 |
| **Evaluating** | 0 | 0 | 0 | 0 | 4 | 0 | 0 |
| **Creating** | 0 | 0 | 0 | 0 | 0 | 4 | 0 |


## 📝 Inference Logs

<details>
<summary>Click to view all 24 individual question classification logs</summary>

| Index | Language | Question | Expected Level | Predicted Level | Latency (s) | Correct? |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | EN | `What is the capital of Egypt?` | Remembering | Remembering | 195.33s | ✓ |
| 2 | EN | `Define the term 'photosynthesis' in a single sentence.` | Remembering | Remembering | 111.38s | ✓ |
| 3 | AR | `ما هي عاصمة المملكة العربية السعودية؟` | Remembering | Remembering | 94.39s | ✓ |
| 4 | AR | `اذكر قانون أوم للكهرباء بالتفصيل.` | Remembering | Remembering | 130.66s | ✓ |
| 5 | EN | `Explain photosynthesis in your own words.` | Understanding | Understanding | 96.70s | ✓ |
| 6 | EN | `Summarize the main differences between plant and animal cells.` | Understanding | Analyzing | 104.50s | ✗ |
| 7 | AR | `اشرح عملية التمثيل الضوئي بكلماتك.` | Understanding | Understanding | 111.46s | ✓ |
| 8 | AR | `فسر لماذا تشرق الشمس من الشرق وتغرب من الغرب.` | Understanding | Understanding | 118.68s | ✓ |
| 9 | EN | `How do you use Ohm's law to calculate current?` | Applying | Applying | 108.83s | ✓ |
| 10 | EN | `Apply Newton's second law to find the acceleration of a 5kg block pulled by a 10N force.` | Applying | Applying | 113.39s | ✓ |
| 11 | AR | `كيف تستخدم قانون أوم لحساب شدة التيار؟` | Applying | Applying | 125.15s | ✓ |
| 12 | AR | `احسب المساحة الكلية لغرفة مستطيلة طولها 5 أمتار وعرضها 4 أمتار.` | Applying | Applying | 143.48s | ✓ |
| 13 | EN | `Compare democratic and authoritarian systems.` | Analyzing | Analyzing | 100.24s | ✓ |
| 14 | EN | `Analyze the components of water and explain how hydrogen and oxygen bonds form.` | Analyzing | Analyzing | 101.29s | ✓ |
| 15 | AR | `قارن بين النظامين الديمقراطي والشمولي.` | Analyzing | Unknown | 300.00s | ✗ |
| 16 | AR | `حلل الأسباب الرئيسية التي أدت إلى اندلاع الحرب العالمية الأولى.` | Analyzing | Analyzing | 108.80s | ✓ |
| 17 | EN | `Evaluate the effectiveness of this education policy.` | Evaluating | Evaluating | 106.07s | ✓ |
| 18 | EN | `Critique the argument presented in the article regarding global warming.` | Evaluating | Evaluating | 101.77s | ✓ |
| 19 | AR | `قيم فعالية هذه السياسة التعليمية.` | Evaluating | Evaluating | 95.75s | ✓ |
| 20 | AR | `ما رأيك في استخدام الطاقة النووية لتوليد الكهرباء؟ برر إجابتك.` | Evaluating | Evaluating | 102.26s | ✓ |
| 21 | EN | `Design a campaign to reduce plastic waste.` | Creating | Creating | 104.11s | ✓ |
| 22 | EN | `Create a mock-up layout for an eco-friendly park.` | Creating | Creating | 90.41s | ✓ |
| 23 | AR | `صمم حملة لتقليل استخدام البلاستيك.` | Creating | Creating | 51.36s | ✓ |
| 24 | AR | `ابتكر فكرة جديدة لتطبيق هاتف ذكي يساعد المكفوفين.` | Creating | Creating | 63.47s | ✓ |

</details>
