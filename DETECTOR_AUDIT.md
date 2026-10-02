# AlpasFarm Detector Audit

Date: 2026-10-02

## Owner's likely target

The live camera scanner now uses the newly trained local goat/sheep ONNX detector for species and boxes, then local image rules for cautious visible observations. QR health scans run on-device and do not send images to a cloud vision API. The old `cameraML.ts` MobileNet hook remains a compatibility no-op.

## Live production routing

1. `/camera-screening` renders `LiveObjectDetectionCamera`; the QR-linked health stage enters this camera flow.
2. Camera, shutter, upload, `AnimalCameraScanModal`, and inline scan paths use `localSpeciesDetector.ts` with ONNX Runtime Web and `goat_sheep_yolov8n.onnx`.
3. `localAnimalScan.ts` applies local visible-image rules. It reports observations and a manual-check recommendation; it does not diagnose disease or infer temperature, pulse, or breathing.
4. The former cloud vision routes and client scanner have been removed; no Gemini dependency is required for QR health scanning.
5. `ml-server/app/main.py` is not referenced by the frontend. It has no checked-in weights in `ml-server/models`, so it falls back to ImageNet MobileNetV2, which is not a goat/sheep detector. Its optional hardcoded ten-class map also disagrees with the repository YAMLs.

## Model and dataset class audit

| Pipeline/artifact | Actual classes | Sheep status | Runtime status |
|---|---|---|---|
| `public/models/goat_sheep_yolov8n.onnx` | `goat`, `sheep` | Trained class | Live local species detector |
| `public/models/efficientdet_lite0.tflite` | Pretrained COCO, including `person` and `sheep`; no goat | Real pretrained class, not AlpasFarm-trained | Live local generic detector |
| `datasets/4skwhnrscr/data.yaml` | `goat_face`, `eye`, `mouth`, `ear`, `goat_body` | Absent | Goat-only training source |
| `alpasfarm_yolo_goat_health_1000_scaffold/data.yaml` | `goat`, `eye_discharge`, `nasal_discharge`, `skin_lesion`, `abnormal_posture`, `possible_lameness` | Absent | Goat-only scaffold |
| `ALPASFARM-Goat-Pose/data.yaml` | One `goat` class plus 14 keypoints | Absent | Goat-only pose experiment |
| `ml-server/app/model_loader.py` | Ten hardcoded anatomical/health labels | Absent | Optional unused server loader |
| `convert_darknet_yolov4.py` | `goat_face`, `eye`, `mouth`, `ear` | Absent | Legacy inspector; weights absent |
| Former cloud vision endpoints | Removed from this flow | — | Not deployed |

`public/models/goat_sheep_yolov8n.onnx` was trained from `Sheep vs Goat.v16i.yolov8.zip`. It is a two-class species detector, separate from the older ML folders and health-label datasets.

## Data and evaluation inventory

- `ALPASFARM-Goat-Pose/dataset_report.json` records 1,107 goat-only pose images: 884 train, 109 validation, 114 test. It reports annotations, not detector precision/recall/mAP.
- 4skwhnrscr documentation claims 2,991 goat images and 15,072 boxes, but its checked-in data has no trained weights and the trainer points at a separate `yolo_dataset` path.
- `test_fixtures/` contains eight unlabeled smoke images: car, cat, cow, dog, door, empty, goat/person, and person. There is no sheep fixture or ground truth, so these cannot produce species precision, recall, or mAP.
- The included dataset was split by source-image group into 1,685 train, 356 validation, and 372 held-out test images.
- Held-out metrics for the current export: overall mAP@0.5 0.6855 and mAP@0.5:0.95 0.4570; goat mAP@0.5 0.6549; sheep mAP@0.5 0.7160.
- The ML-server tests are API smoke tests; the pose inference test uses a pretrained checkpoint rather than a repository-trained checkpoint.

## Findings and implementation boundary

- The old `CAMERA_SCREENING_REPORT.md` documents a retired local health classifier and does not describe the current local species-plus-observation flow.
- Smoothing exists and the new two-class model has an actual held-out test, but it has not yet been tested on farm-owned images or deployed long enough for temporal stability measurements.
- The model is trained on a public supplementary dataset, not proof of production farm accuracy. Evaluate with farm-owned goat/sheep images before claiming deployment quality.

## Guardrails

