# 🦷 Dental Chatbot (RAG + GPT + Gradio)

A specialized chatbot focused on **dentistry**, built with:
- [LangChain](https://www.langchain.com/) for Retrieval-Augmented Generation (RAG).
- [ChromaDB](https://www.trychroma.com/) as the vector database.
- [HuggingFace Embeddings](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2).
- [OpenAI API](https://platform.openai.com/) for generating responses.
- [Gradio](https://gradio.app/) for the user interface.

---

## 🚀 Features
- Answers **only** dentistry-related questions.
- Supports **Arabic and English**.
- Responds to greetings (e.g., "صباح الخير", "مساء الخير", "السلام عليكم", "hi", "hello").
- If the input is not related to dentistry → returns a polite default message.
- If context is insufficient → answers from general dental knowledge or advises consulting a dentist.
- Interactive **Gradio UI** with a send button and **streaming responses** (like ChatGPT).

---

## 📂 Project Structure

app.py                        # Main app with Gradio interface build_database.py             # Script to build Chroma database rag_console.py                # Console-based testing version retrieval_test.py             # Retrieval testing script dentistry_dataset_classified_cleaned_done.csv   # Classified dental dataset requirement.txt               # Project dependencies ChatBot.ipynb / TESTbot.ipynb # Jupyter notebooks for experiments


---

## ⚙️ Requirements
- Python 3.9+
- OpenAI API key
- Dependencies listed in `requirement.txt`

---

## 📥 Installation & Usage

1. Clone the repository:
   ```bash
   git clone https://github.com/USERNAME/dental-chatbot.git
   cd dental-chatbot

2. Create a virtual environment and install dependencies:
   python -m venv venv
   source venv/bin/activate   # Linux/Mac
   venv\Scripts\activate      # Windows
   pip install -r requirement.txt

3. Create a .env file and add your OpenAI API key
   OPENAI_API_KEY=your_api_key_here

4. Build the Chroma database (run once):
   python build_database.py

5. Run the app:
   python app.py

---

## Doctor Scheduling Agent (PostgreSQL + LangGraph)

> **REMOVED (Phase 5).** The `doctor_agent/` directory that was previously here has been deleted.
>
> The canonical, active version lives at: `python_ai_gateway/doctor_agent/`
>
> The unified Python AI gateway (`python_ai_gateway/app.py`) imports the agent and exposes it at `/ai/scheduling-agent/...`.
> All scheduling agent work happens in `python_ai_gateway/doctor_agent/`.

The scheduling module previously located in this directory (`Rag_Model/Rag_Model/doctor_agent/`) has been removed.

### What it does
- Manages doctors, specialties, biography, clinic location, and weekly schedules.
- Supports half-hour slots (30 minutes) from start time to end time.
- Shows available slots (green) and booked slots (red).
- Allows booking by selecting doctor + date + time.
- Stores and returns patient bookings by phone number.
- Uses **LangGraph** agent to answer questions about doctors, schedules, clinics, and bookings.

### Database
- Uses **PostgreSQL** (not SQLite).
- Configure connection via environment variable:

```env
DATABASE_URL=postgresql+psycopg://postgres:postgres@localhost:5432/dental_agent_db
OPENAI_API_KEY=your_api_key_here
OPENAI_MODEL=gpt-4o-mini
```

### Run the scheduling backend

1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

2. Seed demo doctors/clinics/schedules:
   ```bash
   python -m doctor_agent.seed_demo_data
   ```

3. Run API + temporary frontend:
   ```bash
   uvicorn doctor_agent.main:app --reload
   ```

4. Open in browser:
   - `http://127.0.0.1:8000/`

### Important notes
- Friday can be configured as off-day per doctor.
- Schedules are fully editable per doctor/day using API endpoint:
  - `POST /api/doctors/{doctor_id}/schedule`
- The UI in `doctor_agent/static/` is a temporary JS/CSS demo for integration planning.
