# Model evaluation plan

## Objective
Evaluate whether acoustic features and lightweight models can distinguish normal pump operation from abnormal patterns under field noise. Treat all targets as planned acceptance criteria until measured on a held-out dataset.

## Baselines
1. Rule-based RMS and spectral-change baseline.
2. One-Class SVM trained on healthy windows.
3. Isolation Forest trained on healthy windows.
4. Supervised classification only when enough independently reviewed abnormal samples exist.

## Dataset discipline
Group recordings by pump/session before splitting. Keep the final test set untouched during feature and threshold selection. Report class counts, duration, and noise conditions.

## Metrics
Report macro-F1, per-class precision/recall, abnormal-event recall, confusion matrix, and false alerts per healthy operating hour. Measure latency, battery use, missed windows, clipping, and offline buffering separately.

## Planned targets
- Macro-F1 ≥ 0.85.
- Abnormal-event recall ≥ 80%.
- At most one false alert per eight healthy operating hours.
- Local detection within 10 seconds of sustained abnormality.
- Alert delivery within 60 seconds under cellular coverage.

Every result must include model version, dataset version, split, and test date. Never present targets as achieved measurements.