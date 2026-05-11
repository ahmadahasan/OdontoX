# 🦷 Dental AI Assistant — Full Project Documentation

> **Last Updated**: April 21, 2026  
> **Status**: Active Development  
> **Goal**: Dental X-ray analysis chatbot with 90%+ mAP50 object detection model

---

## 📋 Table of Contents

- [Project Overview](#project-overview)
- [Architecture](#architecture)
- [Component 1: YOLO Dental X-Ray Model](#component-1-yolo-dental-x-ray-model)
  - [Classes](#7-dental-classes)
  - [Datasets](#datasets)
  - [Data Pipeline](#data-pipeline)
  - [Training History](#training-history)
  - [Current Best Results](#current-best-results)
  - [Known Data Issues](#known-data-issues)
  - [What's Next — Data & Model](#whats-next--data--model)
  - [Progress Notes](#progress-notes)
- [Component 2: RAG Dental Chatbot](#component-2-rag-dental-chatbot)
  - [Tech Stack](#tech-stack)
  - [Features](#features)
  - [Chatbot Status](#chatbot-status)
- [Component 3: User Database](#component-3-user-database)
- [Recent Development Log (Apr 2026)](#recent-development-log-apr-2026)
- [File Structure](#file-structure)
- [Unified Dependencies](#unified-dependencies)
- [How to Run](#how-to-run)
- [Roadmap](#roadmap)

---

## Project Overview

This is a **full-stack dental AI project** consisting of three main components:

1. **YOLO11l OD Model** — Object detection model trained to detect 7 dental conditions from panoramic X-ray images (previously YOLO11m-seg)
2. **RAG Chatbot** — A Gradio-based chatbot that answers dental questions using RAG (Retrieval-Augmented Generation) with GPT-4o-mini and ChromaDB
3. **User Database** — SQLite-based backend for user authentication, conversation persistence, and X-ray result storage

The chatbot integrates the YOLO model to analyze uploaded dental X-rays, provides interactive annotated results with hover tooltips, and uses retrieved dental knowledge to give professional, context-aware responses.

---

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Gradio UI (Frontend)                  │
│  ┌──────────────┐  ┌──────────────┐  ┌───────────────┐  │
│  │  Chat Panel   │  │ X-Ray Panel  │  │  Auth/Profile │  │
│  │  (Messages)   │  │ (Upload/View)│  │  (Pending)    │  │
│  └──────┬───────┘  └──────┬───────┘  └───────┬───────┘  │
└─────────┼─────────────────┼──────────────────┼──────────┘
          │                 │                  │
     ┌────▼────┐      ┌────▼────┐       ┌─────▼─────┐
     │ RAG Bot │      │  YOLO   │       │  SQLite   │
     │ GPT-4o  │◄────►│ 11m-seg │       │  Database │
     │ ChromaDB│      │ 7-class │       │ (Pending) │
     └─────────┘      └─────────┘       └───────────┘
```

---

## Component 1: YOLO Dental X-Ray Model

### 7 Dental Classes

| ID | Class (EN)           | Class (AR)    | Severity | Color        |
|----|----------------------|---------------|----------|--------------|
| 0  | Caries               | تسوس          | medium   | (0, 229, 255)|
| 1  | Crown                | تاج           | info     | (255, 255, 0)|
| 2  | Filling              | حشوة          | info     | (255, 0, 0)  |
| 3  | Impacted tooth       | سن مطمور      | high     | (0, 255, 0)  |
| 4  | Implant              | زراعة         | info     | (255, 0, 255)|
| 5  | Periapical lesion    | آفة ذروية     | medium   | (255, 215, 0)|
| 6  | Root Canal Treatment | علاج عصب      | medium   | (255, 165, 0)|

### Datasets

#### Source Datasets (Raw)

| Dataset | Location | Images | Notes |
|---------|----------|--------|-------|
| **Original (v3)** | `E:\Download\DentalDatasets_New\merged_dental_yolov8_clean_v3_7class` | 18,737 | 7-class YOLO format, cleaned |
| **newData (vzrad2)** | `E:\Download\DentalDatasets_New\newData\vzrad2.v1i.yolov8` | 9,511 | 8-class (different mapping), 51.5% overlap with Original |
| **DENTEX** | `E:\Download\DentalDatasets_New\DENTEX\...` | 705 | COCO JSON format, 0% overlap, 4 classes only |

#### Overlap Analysis Results

```
newData (vzrad2):
  Total unique images: 9,506
  Overlap with current: 4,895 (51.5%)
  UNIQUE (new): 4,611 (48.5%)    ← these were added

DENTEX:
  Total unique images: 705
  Overlap with current: 0 (0.0%)
  UNIQUE (new): 705 (100.0%)     ← all added

DENTEX vs newData overlap: 0
```

#### Merged Dataset

| Dataset | Location | Status |
|---------|----------|--------|
| **merged_dental_v4_final** | `E:\Download\DentalDatasets_New\merged_dental_v4_final` | ✅ Created |
| **merged_dental_v4_balanced** | `E:\Download\DentalDatasets_New\merged_dental_v4_balanced` | ⚠️ v1 — IR=3.60 (superseded) |
| **merged_dental_v4_balanced_v2** | `E:\Download\DentalDatasets_New\merged_dental_v4_balanced_v2` | ✅ **CURRENT — IR=1.51** |

### Data Pipeline

```mermaid
graph TD
    A["Original Dataset<br>18,737 images<br>7 classes"] --> D["merge_datasets.py"]
    B["newData vzrad2<br>+4,611 unique<br>8→7 class remap"] --> D
    C["DENTEX<br>+705 unique<br>JSON→YOLO convert"] --> D
    D --> E["merged_dental_v4_final<br>23,918 images"]
    E --> F1["balance_dataset.py v1<br>⚠️ IR=3.60"]
    F1 --> G1["merged_dental_v4_balanced<br>⚠️ Filling still 30%"]
    E --> F2["balance_dataset_v2.py<br>✅ Filling cap + oversample"]
    F2 --> G2["merged_dental_v4_balanced_v2<br>✅ IR=1.51"]
    G2 --> H["Upload to Kaggle"]
    H --> I["Train YOLO11l OD<br>Target: 90% mAP50"]
```

#### Class Mapping Tables

**newData (vzrad2) → Target:**

| vzrad2 ID | vzrad2 Class | → | Target ID | Target Class |
|-----------|--------------|---|-----------|--------------|
| 0 | Caries | → | 0 | Caries |
| 1 | Crown | → | 1 | Crown |
| 2 | Filling | → | 2 | Filling |
| 3 | Implant | → | 4 | Implant |
| 4 | Missing teeth | ⛔ | — | SKIPPED (not in our classes) |
| 5 | Periapical lesion | → | 5 | Periapical lesion |
| 6 | Root Piece | ⛔ | — | SKIPPED (not in our classes) |
| 7 | Root canal obturation | → | 6 | Root Canal Treatment |

**DENTEX (category_id_3) → Target:**

| DENTEX ID | DENTEX Class | → | Target ID | Target Class |
|-----------|--------------|---|-----------|--------------|
| 0 | Impacted | → | 3 | Impacted tooth |
| 1 | Caries | → | 0 | Caries |
| 2 | Periapical Lesion | → | 5 | Periapical lesion |
| 3 | Deep Caries | → | 0 | Caries (merged) |

### Class Distribution (merged_dental_v4_final — BEFORE balancing)

| ID | Class | Annotations | % | Status |
|----|-------|-------------|---|--------|
| 0 | Caries | 20,913 | 10.4% | ⚠️ Weak detection (35% mAP50 historically) |
| 1 | Crown | 18,949 | 9.4% | ✅ Good |
| 2 | **Filling** | **87,292** | **43.3%** | 🔴 **Massively over-represented** |
| 3 | Impacted tooth | 26,231 | 13.0% | ✅ Excellent (90.5% mAP50) |
| 4 | **Implant** | **5,353** | **2.7%** | 🔴 **Severely under-represented** |
| 5 | Periapical lesion | 13,984 | 6.9% | ⚠️ Very weak detection (10.7% mAP50 historically) |
| 6 | Root Canal Treatment | 28,606 | 14.2% | ✅ Good |
| **Total** | | **201,328** | | **Imbalance Ratio: 16.31** |

### Class Distribution (merged_dental_v4_balanced v1 — SUPERSEDED)

| ID | Class | Annotations | % | Notes |
|----|-------|-------------|---|-------|
| 0 | Caries | 31,622 | 12.0% | ✅ Boosted |
| 1 | Crown | 30,800 | 11.7% | ✅ Boosted |
| 2 | Filling | 79,925 | 30.4% | ⚠️ Still too high |
| 3 | Impacted tooth | 33,025 | 12.6% | ✅ Boosted |
| 4 | Implant | 22,197 | 8.4% | ✅ Boosted |
| 5 | Periapical lesion | 27,471 | 10.5% | ✅ Boosted |
| 6 | Root Canal Treatment | 37,672 | 14.3% | ✅ Boosted |
| **Total** | | **262,712** | | **Imbalance Ratio: 3.60** |

### Class Distribution (merged_dental_v4_balanced_v2 — CURRENT ⭐)

| ID | Class | Annotations (train) | % | Notes |
|----|-------|---------------------|---|-------|
| 0 | Caries | 22,758 | 14.0% | ✅ Balanced |
| 1 | Crown | 23,495 | 14.4% | ✅ Balanced |
| 2 | Filling | 22,001 | 13.5% | ✅ **Capped to max 2/image** |
| 3 | Impacted tooth | 24,728 | 15.2% | ✅ Balanced |
| 4 | Implant | 19,850 | 12.2% | ✅ Boosted (×4.5) |
| 5 | Periapical lesion | 20,141 | 12.4% | ✅ Boosted (×1.7) |
| 6 | Root Canal Treatment | 29,974 | 18.4% | ✅ Natural |
| **Total (train)** | | **162,947** | | **Imbalance Ratio: 1.51** |
| **Total (all splits)** | | **188,978** | | **33,405 images** |

**Key improvements in v2:**
1. ✅ **Filling capped** to max 2 annotations per image (removed 54,722 excess Filling bboxes)
2. ✅ **All labels verified** as pure OD format (5 parts per line)
3. ✅ **Zero duplicates**, zero cross-split leakage
4. ✅ **421 tiny boxes removed** (area < 0.01%)
5. ✅ **69,426 segmentation polygons** converted to bboxes

### Training History

#### Training Run 1: YOLOv8s Detection (OLD — different task)
- **Task**: Object Detection (boxes only)
- **Model**: `yolov8s.pt` (11M params)
- **Classes**: 7 (Impacted, Caries, Filling, Crown, Implant, Bridge, Root_Canal) — **different class set!**
- **Result**: **~80% mAP50** ✅
- **Key settings**: `dropout=0.15`, `label_smoothing=0.1`, `mosaic=0.5`
- **Note**: This was detection NOT segmentation — can't directly compare

#### Training Run 2: YOLOv8l-seg (Kaggle)
- **Task**: Instance Segmentation
- **Model**: `yolov8l-seg.pt` (46M params)
- **Data**: `merged_dental_yolov8_clean_v3_7class` with oversampling
- **imgsz**: 1024
- **Result**: ~57.5% mAP50 (Box), ~54% mAP50 (Mask) after 11 epochs
- **Problem**: Way too slow (~62 min/epoch), overfitting, augmentation was DISABLED
- **Status**: ❌ Abandoned

#### Training Run 3: YOLO11m-seg (Kaggle) ← LATEST / BEST
- **Task**: Instance Segmentation
- **Model**: `yolo11m-seg.pt`
- **Data**: `merged_dental_v4_final` (23,918 images, 7 classes)
- **imgsz**: 640
- **batch**: 4
- **epochs**: 120 (completed all 120)
- **optimizer**: AdamW, lr0=0.0003, lrf=0.01
- **augmentation**: `fliplr=0.5`, `mosaic=1.0`, `scale=0.5`, `erasing=0.4`
- **Training time**: ~211,175 seconds (~58.6 hours)

### Current Best Results (YOLO11m-seg, 120 epochs)

| Metric | Box (B) | Mask (M) |
|--------|---------|----------|
| **mAP50** | **0.845** | **0.824** |
| **mAP50-95** | **0.585** | **0.479** |
| **Precision** | 0.861 | 0.834 |
| **Recall** | 0.807 | 0.788 |

#### Training Progress Summary

| Epoch | Box mAP50 | Mask mAP50 | Notes |
|-------|-----------|------------|-------|
| 1 | 0.516 | 0.487 | Starting |
| 10 | 0.683 | 0.655 | Fast improvement |
| 20 | 0.718 | 0.693 | |
| 30 | 0.749 | 0.719 | |
| 40 | 0.777 | 0.751 | |
| 50 | 0.796 | 0.772 | |
| 60 | 0.809 | 0.785 | |
| 70 | 0.818 | 0.794 | Slowing down |
| 80 | 0.825 | 0.803 | |
| 90 | 0.830 | 0.810 | |
| 100 | 0.835 | 0.815 | |
| 110 | 0.840 | 0.820 | |
| **120** | **0.845** | **0.824** | **Still improving slowly** |

#### Loss Trends (Epoch 120)

| Loss | Train | Val | Trend |
|------|-------|-----|-------|
| Box Loss | 0.946 | 1.065 | ✅ Both decreasing |
| Seg Loss | 1.451 | 1.659 | ✅ Both decreasing |
| Cls Loss | 0.483 | 0.573 | ✅ Both decreasing |
| DFL Loss | 0.913 | 0.959 | ✅ Both decreasing |

> **Important**: The model was still improving at epoch 120 — no plateau or early stop triggered. More epochs with better data could push mAP higher.

#### Training Run 4: YOLOv8m OD Trial (Kaggle) — Balanced Data v1
- **Task**: Object Detection
- **Model**: `yolov8m.pt` (25.9M params)
- **Data**: `merged_dental_v4_balanced` (v1, IR=3.60)
- **Epochs**: 30
- **Result**: **64.7% mAP50** — plateau at epoch 22
- **Problem**: Only 30 epochs, LR exhausted (cosine with lrf=0.01), no dropout/label_smoothing
- **Lesson**: Confirmed balanced data works, but need more epochs + YOLO11 + regularization
- **Status**: ❌ Exploratory only

### Known Data Issues

1. ~~**🔴 Filling over-representation**: 87,292 annotations (43.3%)~~ → ✅ **FIXED in v2** (capped to 13.5%)
2. ~~**🔴 Implant under-representation**: 5,353 annotations (2.7%)~~ → ✅ **FIXED in v2** (boosted to 12.2%)
3. **⚠️ Periapical lesion**: Small objects, hard to detect even for dentists — historically 10.7% mAP50
4. **⚠️ Caries**: Visually subtle, low recall — historically 35% mAP50
5. ~~**⚠️ Imbalance Ratio**: 16.31~~ → ✅ **FIXED** (now 1.51)
6. **❓ Label quality**: Not fully audited — 421 tiny boxes removed, but may still contain noisy annotations
7. ~~**❓ Train/Val leakage**: Not checked~~ → ✅ **VERIFIED** (0 cross-split duplicates)

### What's Next — Data & Model

#### ~~Step 1: Balance Dataset~~ ✅ DONE

The script `balance_dataset_v2.py` has been **executed successfully**. This is the **final version** with Filling cap.

**Output**: `E:\Download\DentalDatasets_New\merged_dental_v4_balanced_v2`

| Metric | Value |
|--------|-------|
| Total images | 33,405 (train 29,638 / valid 1,907 / test 1,860) |
| Total annotations | 188,978 |
| Imbalance Ratio | **1.51** |
| Filling % (train) | 13.5% (was 44.3%) |
| Implant % (train) | 12.2% (was 2.6%) |
| Label format | 100% OD (5 parts per line) |
| Duplicates | 0 |
| Cross-split leakage | 0 |

**What `balance_dataset_v2.py` does**:
1. ✅ Full image validation (PIL verify + load)
2. ✅ Label cleanup (invalid lines, tiny boxes < 0.002 dim, out-of-bound)
3. ✅ Converts segmentation polygons → OD bboxes (69,426 converted)
4. ✅ Prevents train/val/test leakage by MD5 hash check
5. ✅ Removes within-split duplicates
6. ✅ **Caps Filling to max 2 annotations per image** (removed 54,722 excess)
7. ✅ Undersamples Filling-only images (dropped 438)
8. ✅ Oversamples weak classes to 20K minimum (Implant ×4.5, Periapical ×1.7, Crown ×1.2, Caries ×1.1)
9. ✅ Safe augmentation: flip_lr, brightness ±20%, contrast ±20%
10. ✅ Creates `data.yaml` and `balance_report.json`

#### ~~Step 2: Upload to Kaggle~~ → IN PROGRESS

Upload `merged_dental_v4_balanced_v2` as Kaggle Dataset: `merged-dental-v4-balanced-v2`

#### Step 3: Train YOLO11l OD ← **CURRENT PRIORITY**

Notebook: `od-train-yolo11l-balanced.ipynb`

```python
model = YOLO('yolo11l.pt')  # 25.3M params

results = model.train(
    data='runtime_data.yaml',
    imgsz=640,
    batch=16,
    epochs=150,
    patience=30,

    # Optimizer
    optimizer='AdamW',
    lr0=0.001,
    lrf=0.01,
    cos_lr=True,
    weight_decay=0.0005,
    warmup_epochs=5,

    # Regularization (KEY!)
    dropout=0.15,
    label_smoothing=0.1,

    # Augmentation (conservative for dental X-rays)
    mosaic=0.5,
    mixup=0.1,
    close_mosaic=15,
    fliplr=0.5,
    flipud=0.0,
    degrees=5.0,
    scale=0.3,
    multi_scale=True,
    erasing=0.0,

    # Gradient accumulation
    nbs=64,              # effective batch = 64

    # Saving
    save_period=5,
    amp=True,
    device=0,
    seed=42,
)
```

#### Target Performance

| Scenario | Expected mAP50 (Box) |
|----------|------------------------|
| YOLO11m-seg, unbalanced, 120 epochs | 84.5% |
| YOLOv8m OD trial, balanced v1, 30 epochs | 64.7% |
| **YOLO11l OD, balanced v2, 150 epochs** | **88-92%** |

#### Estimated Training Time

| | Value |
|---|---|
| ~min/epoch | ~25 min |
| Total | ~62.5 hours |
| Kaggle sessions (12h) | 5-6 sessions with resume |
| Checkpoint interval | Every 5 epochs |

---

## Progress Notes

**Latest session (April 13, 2026):**
- ✅ Analyzed 30-epoch OD trial results (YOLOv8m): 64.7% mAP50, plateaued at epoch 22
- ✅ Decided: OD (not seg) with YOLO11l for best chance at 90%
- ✅ Created `balance_dataset_v2.py` with **Filling cap** (max 2/image)
- ✅ Generated `merged_dental_v4_balanced_v2`: **IR=1.51**, 33,405 images, 188,978 annotations
- ✅ All data issues verified: 0 duplicates, 0 leakage, 100% pure OD labels
- ✅ Created `od-train-yolo11l-balanced.ipynb` with full hyperparameter optimization
- 🔜 Next: Upload balanced_v2 to Kaggle → Start YOLO11l training

**Previous session (April 11, 2026):**
- ✅ Ran `balance_dataset.py` (v1) and created `merged_dental_v4_balanced`
- ✅ Output: 37,712 images, IR=3.60 (Filling still 30.4%)
- ✅ Created `od-train-balanced.ipynb` and `od-resume-balanced.ipynb`
- 🧪 Ran 30-epoch trial on Kaggle

## Component 2: RAG Dental Chatbot

### Tech Stack

| Component | Technology |
|-----------|-----------|
| **UI** | Gradio (≥5.6.0) |
| **LLM** | GPT-4o-mini via LangChain |
| **Embeddings** | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` |
| **Vector DB** | ChromaDB (local) |
| **Knowledge Source** | Google Drive dental knowledge base |
| **X-Ray Model** | YOLO11m-seg (local weights) |
| **Language** | Bilingual (Arabic + English) |

### Features

- ✅ **RAG-based Q&A**: Retrieves dental knowledge from ChromaDB, generates responses via GPT-4o-mini
- ✅ **X-Ray Analysis**: Upload panoramic X-ray → YOLO detects 7 conditions → interactive HTML overlay with hover tooltips and fullscreen zoom
- ✅ **Bilingual**: Detects Arabic/English and responds accordingly
- ✅ **Safety**: Blocks non-dental questions, NEVER prescribes medications
- ✅ **Greeting & Smalltalk**: Handles Arabic/English greetings naturally
- ✅ **Medication Filter**: Post-processes responses to remove any medication names that slip through
- ✅ **Streaming**: Real-time token streaming for natural conversation feel

### Chatbot System Prompt Rules

1. **Dental only** — refuses non-dental questions politely
2. **No medications** — never names specific drugs, advises visiting dentist
3. **Language matching** — responds in user's language
4. **X-ray explanation** — explains each finding in simple terms
5. **RAG context priority** — uses retrieved knowledge first, then general knowledge
6. **AI disclaimer** — reminds patients this is AI-assisted, not a diagnosis

### Chatbot Status

| Feature | Status |
|---------|--------|
| Core chatbot (RAG + GPT-4o-mini) | ✅ Working |
| X-ray analysis (YOLO integration) | ✅ Working |
| Interactive HTML overlay | ✅ Working |
| Database module (`database.py`) | ✅ Created |
| Auth UI (login/register) | ❌ Not built |
| Conversation persistence | ❌ Not integrated |
| X-ray results storage | ❌ Not integrated |
| Memory system (bot remembers past) | ❌ Not integrated |
| Sidebar (history/results) | ❌ Not built |

> **Note**: `database.py` is fully written with all functions but `chatbot_app.py` only does `import database as db` without calling any functions. The UI still runs without login/persistence.

---

## Component 3: User Database

**File**: `Rag_Model/Rag_Model/database.py`  
**Database**: SQLite (`dental_app.db`)  
**Status**: ✅ Module complete, ❌ Not integrated with UI

### Tables

| Table | Purpose |
|-------|---------|
| `users` | User accounts (full_name, phone, password_hash, age, gender) |
| `sessions` | Login sessions with expiration (supports "Remember Me") |
| `conversations` | Chat sessions per user, auto-titled from first message |
| `messages` | Individual messages (role, content, timestamp) |
| `xray_results` | Saved X-ray analyses (original image, annotated image, diagnosis JSON) |

### Key Functions

| Function | Status |
|----------|--------|
| `create_user()` / `authenticate_user()` | ✅ Ready |
| `create_session()` / `validate_session()` | ✅ Ready |
| `get_user_profile()` / `update_user_profile()` | ✅ Ready |
| `change_password()` | ✅ Ready |
| `create_conversation()` / `save_message()` | ✅ Ready |
| `get_user_conversations()` / `get_conversation_messages()` | ✅ Ready |
| `save_xray_result()` / `get_user_xray_results()` | ✅ Ready |
| `get_user_memory_context()` | ✅ Ready — builds context from past conversations for bot memory |

### Password Security
- Uses `PBKDF2-SHA256` with random salt (100,000 iterations)
- No external dependency needed (uses Python's `hashlib`)

---

## File Structure

```
E:\Project_Chatbot\
│
├── 📁 Rag_Model/Rag_Model/          # Main chatbot application
│   ├── chatbot_app.py                # Gradio UI + RAG bot + YOLO integration (626 lines)
│   ├── database.py                   # SQLite database module (404 lines)
│   ├── build_database.py             # ChromaDB builder from Google Drive
│   ├── dental_app.db                 # SQLite database file
│   ├── dentistry_dataset_*.json      # Dental knowledge base (JSON)
│   ├── .env                          # API keys (OPENAI_API_KEY)
│   ├── service_account.json          # Google Drive credentials
│   ├── 📁 doctor_agent/              # FastAPI + PostgreSQL scheduling module + LangGraph tools
│   │   ├── main.py                   # API entrypoint and static web app hosting
│   │   ├── service.py                # Booking logic, availability, patient bookings
│   │   ├── agent.py                  # LangGraph scheduling agent tools
│   │   └── 📁 static/                # Temporary JS/CSS/HTML scheduling UI
│   └── 📁 chroma_db/                 # ChromaDB vector store
│
├── 📄 req.txt                        # Single dependency file for the entire project
│
├── 📁 weights/weights/               # YOLO model weights
│   └── best.pt                       # Current best YOLO11m-seg weights
│
├── 📄 Data Preparation Scripts:
│   ├── check_data.py                 # Inspect DENTEX + newData structure & class distribution
│   ├── check_overlap.py              # Find duplicate images across datasets (MD5 hash)
│   ├── merge_datasets.py             # Merge 3 datasets → merged_dental_v4_final
│   ├── balance_dataset.py            # v1: OD balancer (IR=3.60, superseded)
│   ├── balance_dataset_v2.py         # v2: OD balancer with Filling cap (IR=1.51) ⭐ CURRENT
│   └── oversample_implant.py         # Old: Simple Implant oversampling (superseded)
│
├── 📄 Training Files:
│   ├── args.yaml                     # YOLO training hyperparameters (from last training)
│   ├── results (2).csv               # Full training results: 120 epochs of YOLO11m-seg
│   ├── od-1st.ipynb                  # Object detection training notebook
│   ├── od-train-balanced.ipynb        # OD training on balanced v1 dataset (Kaggle)
│   ├── od-resume-balanced.ipynb       # OD resume training (Kaggle)
│   ├── od-train-yolo11l-balanced.ipynb # ⭐ YOLO11l OD on balanced v2 (CURRENT)
│   └── train_seg_focal.ipynb         # Segmentation training notebook (Kaggle)
│
├── test_xray.jpg                     # Sample X-ray for testing
└── README.md                         # This file
```

### Dataset Locations (External)

```
E:\Download\DentalDatasets_New\
├── merged_dental_yolov8_clean_v3_7class/   # Original cleaned dataset (18,737 images)
│   ├── train/images/ & labels/
│   ├── valid/images/ & labels/
│   └── test/images/ & labels/
│
├── merged_dental_v4_final/                 # After merge (✅ exists, ~23,918 images)
│   ├── train/images/ & labels/
│   ├── valid/images/ & labels/
│   ├── test/images/ & labels/
│   └── data.yaml
│
├── merged_dental_v4_balanced/              # v1 balancing (⚠️ superseded, IR=3.60)
│
├── merged_dental_v4_balanced_v2/           # ⭐ v2 balancing (✅ CURRENT, IR=1.51, 33,405 images)
│
├── newData/vzrad2.v1i.yolov8/              # Source: vzrad2 dataset
│   ├── train/ valid/ test/
│   └── 8 classes (remapped to 7)
│
└── DENTEX/DENTEX/training_data/.../        # Source: DENTEX dataset
    ├── xrays/                              # 705 panoramic X-rays
    └── train_quadrant_enumeration_disease.json   # COCO annotations (4 classes)
```

---

## Recent Development Log (Apr 2026)

### Doctor Scheduling Agent (Completed)

- Added a standalone scheduling module in `Rag_Model/Rag_Model/doctor_agent`.
- Implemented PostgreSQL schema for clinics, doctors, schedules, patients, and appointments.
- Added half-hour slot generation and conflict-safe booking logic.
- Added schedule rules per weekday with Friday off-day support.
- Added patient booking history lookup by phone number.

### FastAPI Endpoints (Completed)

- Added doctors endpoints: profile, availability, schedule updates.
- Added bookings endpoints: create booking + fetch patient bookings.
- Added agent endpoint for LangGraph chat tools.
- Added clinic-driven endpoints for dropdown flow:
  - `GET /api/clinics`
  - `GET /api/clinics/{clinic_id}/doctors`

### Chat-Initiated Booking UX (Completed)

- Added booking intent detection from chat messages.
- Added in-chat booking widget with cascade flow:
  1. Select clinic
  2. Select doctor
  3. Select date
  4. Select available time slot
- Added slot colors: available in green, booked in red.
- Added required responses:
  - Success: booking completed message
  - Busy slot: ask patient to choose another date/time

### Validation and Runtime Checks (Completed)

- Verified endpoint health for new clinic APIs with HTTP 200 responses.
- Verified no diagnostics errors in updated backend/frontend files.
- Stabilized Windows launch path using project-local virtual environment.

---

## Unified Dependencies

The project now uses a single dependency file at the repository root:

- `E:\Project_Chatbot\req.txt`

Install everything from root once:

```bash
cd E:\Project_Chatbot
python -m pip install -r req.txt
```

---

## How to Run

### Chatbot Application

```bash
cd E:\Project_Chatbot

# Create virtual environment
python -m venv venv
venv\Scripts\activate

# Install dependencies (single file for entire project)
pip install -r req.txt

# Open chatbot module folder
cd Rag_Model\Rag_Model

# Set up .env file with OPENAI_API_KEY
# Build ChromaDB (first time only)
python build_database.py

# Run the chatbot
python chatbot_app.py
```

The app launches at `http://localhost:7860` with a public share link.

### Data Preparation (for model training)

```bash
cd E:\Project_Chatbot

# Step 1: Check data overlap (already done)
python check_overlap.py

# Step 2: Merge datasets (already done)
python merge_datasets.py

# Step 3: Balance dataset (NEXT STEP)
python balance_dataset.py

# Step 4: Upload to Kaggle and train
```

### Training on Kaggle

1. Upload balanced dataset to Kaggle as a Dataset
2. Upload `last.pt` / `best.pt` checkpoints as a separate Dataset (`dental-xray-checkpoint`)
3. Create notebook with training code
4. Enable GPU (P100 or T4x2)
5. Run training

**Resuming interrupted training:**
```python
CHECKPOINT = '/kaggle/input/dental-xray-checkpoint/last.pt'
if os.path.exists(CHECKPOINT):
    model = YOLO(CHECKPOINT)
    results = model.train(resume=True, device=0)
```

---

## Roadmap

### ✅ Phase 1: Data Preparation — COMPLETED

- [x] Image validation (remove corrupted/unreadable) — 0 found
- [x] Label cleanup (invalid lines, tiny boxes, out-of-bound) — 421 tiny boxes removed
- [x] Train/val/test leakage check — 0 leaks
- [x] Within-split duplicate check — 0 duplicates
- [x] Seg polygon → OD bbox conversion — 69,426 converted
- [x] Cap Filling to max 2/image — 54,722 excess removed
- [x] Undersample Filling-only images — 438 dropped
- [x] Oversample Implant (×4.5), Periapical (×1.7), Crown (×1.2), Caries (×1.1)
- [x] Run `balance_dataset_v2.py` → `merged_dental_v4_balanced_v2` (**IR=1.51**)
- [x] Verify: 100% OD labels, 0 duplicates, 0 leakage

### 🔴 Phase 2: Model Training (CURRENT PRIORITY)

- [ ] Upload `merged_dental_v4_balanced_v2` to Kaggle
- [ ] Train YOLO11l OD with optimized hyperparameters:
  - `dropout=0.15`, `label_smoothing=0.1`
  - `mosaic=0.5`, `close_mosaic=15`, `warmup_epochs=5`
  - `lr0=0.001`, `cos_lr=True`, `nbs=64`, `patience=30`
- [ ] 150 epochs (~5-6 Kaggle sessions with resume)
- [ ] Compare results: before vs after balancing
- [ ] **Target: 90%+ mAP50 (Box)**

### 🟢 Phase 3: Chatbot Integration

- [ ] Integrate `database.py` with `chatbot_app.py`
- [ ] Build login/register UI
- [ ] Add sidebar with conversation history
- [ ] Add sidebar with X-ray results history
- [ ] Implement bot memory system
- [ ] Save conversations & X-ray results to database

### 🔵 Phase 4: Polish & Deploy

- [ ] Profile management page
- [ ] Search past conversations
- [ ] Compare X-rays over time
- [ ] Export conversations as PDF
- [ ] Deploy to cloud server
- [ ] Upgrade SQLite → PostgreSQL (if needed)

---

## Key Decisions & Lessons Learned

### Why OD Instead of Segmentation?
- Segmentation (YOLO11m-seg) reached 84.5% box mAP50 / 82.4% mask mAP50
- OD is ~3-5% easier on mAP50 → better chance to reach 90%
- The balanced dataset v2 is **OD-only** (bbox labels) — can't train seg on it
- If we need seg later, we can rebuild balanced data with polygon labels
- The chatbot can use bounding boxes with hover overlays (simpler but functional)

### Why YOLO11l?
- `YOLOv8m` (25.9M): reached 64.7% in 30 epochs OD trial — too weak
- `YOLO11m` (20.1M): good but want maximum accuracy
- `YOLO11l` (25.3M): **same size as YOLOv8m** but newer architecture (+3.2% mAP on COCO)
- Fits batch=16 on P100 (proven), ~25 min/epoch
- RT-DETR considered but rejected: heavier, slower, less augmentation support

### Why Balanced Data v2?
- v1 (`balance_dataset.py`): IR=3.60, Filling still 30.4% — not enough
- Problem: 11,135 mixed images had avg 6.3 Filling/image, can't remove without losing other classes
- Solution: **Cap Filling to 2 max per image** → IR dropped from 3.60 to 1.51
- All classes now between 12-18% of train annotations

### Why Dropout + Label Smoothing?
- The 30-epoch OD trial had **no regularization** → plateau at 64.7%
- `dropout=0.15` prevents overfitting on augmented/oversampled images
- `label_smoothing=0.1` prevents overconfident predictions → helps with ambiguous classes (Caries, Periapical)

### Training Platform
- **Kaggle** (free GPU: P100/T4x2)
- Sessions are 12 hours max → training must support resume
- Checkpoints saved every 5 epochs as Kaggle Datasets for persistence

---

## Environment & Dependencies

| Dependency | Version | Purpose |
|------------|---------|---------|
| Python | 3.10+ | Runtime |
| ultralytics | latest | YOLO model |
| torch + torchvision | latest | Deep learning |
| gradio | ≥5.6.0 | Web UI |
| langchain + langchain-openai | latest | RAG pipeline |
| chromadb | latest | Vector store |
| sentence-transformers | latest | Embeddings |
| opencv-python | latest | Image processing |
| pillow | latest | Image I/O |
| numpy | latest | Numerical ops |
| python-dotenv | latest | .env loading |
| google-auth | latest | Google Drive access |

---

## Contact & Notes

- **Training GPU**: Kaggle P100 (free tier)
- **LLM API**: OpenAI GPT-4o-mini (requires API key in `.env`)
- **Embeddings**: Local HuggingFace model (no API needed)
- **YOLO Weights**: Local file at `weights/weights/best.pt`
- **Database**: SQLite (local, no server needed)
