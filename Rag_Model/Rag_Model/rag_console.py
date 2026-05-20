from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain.prompts import ChatPromptTemplate
import os

# --------------------------------------------------------------------------
# 1. تحميل مفتاح API
# --------------------------------------------------------------------------
load_dotenv()
key = os.getenv("OPENAI_API_KEY")
print("Using API Key:", key[:5] + "..." + key[-5:])

# --------------------------------------------------------------------------
# 2. تحميل قاعدة البيانات (Chroma + Embeddings)
# --------------------------------------------------------------------------
persist_directory = "./chroma_db"

print("📂 Loading Chroma database...")
embedding_model = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")

db = Chroma(
    persist_directory=persist_directory,
    embedding_function=embedding_model
)
print("✅ Database loaded successfully!")
print("Number of embeddings stored:", db._collection.count())

# --------------------------------------------------------------------------
# 3. إعداد LLM
# --------------------------------------------------------------------------
llm = ChatOpenAI(model="gpt-5-nano-2025-08-07", temperature=0.7)

# --------------------------------------------------------------------------
# 4. إعداد الـ Retriever
# --------------------------------------------------------------------------
retriever = db.as_retriever(search_type="mmr", search_kwargs={"k": 8})

# --------------------------------------------------------------------------
# 5. إعداد الـ Prompt مع Fallback
# --------------------------------------------------------------------------
prompt = ChatPromptTemplate.from_template("""
You are a professional dental assistant chatbot. 
Your role is to answer queries **only about dentistry**.

Guidelines:
1. User input may be a phrase, statement, or question. Always interpret it as a dental-related query if possible.
2. Always prioritize the retrieved context when forming your answer.
3. If the retrieved context is empty or irrelevant:
   - If the input is clearly NOT related to dentistry:
       - Arabic user → "أنا مخصص فقط للإجابة على أسئلة تخص طب الأسنان."
       - English user → "I am designed to answer dentistry-related questions only."
   - If the input IS related to dentistry but context is insufficient:
       → Answer from your general dental knowledge in a clear and medically accurate way.
4. If the retrieved context is insufficient to give a complete answer:
   - Arabic user → "لا أعرف بشكل كامل، يُفضل أن تسأل طبيب الأسنان مباشرة."
   - English user → "I don’t know for sure, it’s better to ask a dentist directly."
5. Always reply in the same language as the user.
6. Keep answers clear, concise, and medically accurate.

Retrieved context:
{context}

User input:
{input}
""")

# --------------------------------------------------------------------------
# 6. Normalize Input
# --------------------------------------------------------------------------
def normalize_input(user_input: str) -> str:
    text = user_input.strip()
    if not text.endswith("?"):
        text = f"ما هو {text}؟"
    return text

# --------------------------------------------------------------------------
# 7. منطق البوت (RAG + Fallback)
# --------------------------------------------------------------------------
def dental_bot(user_input: str):
    normalized_input = normalize_input(user_input)
    docs = retriever.invoke(normalized_input)

    context_text = "\n".join([d.page_content for d in docs]) if docs else ""

    final_prompt = prompt.format(context=context_text, input=normalized_input)
    response = llm.invoke([{"role": "user", "content": final_prompt}])
    return response.content

# --------------------------------------------------------------------------
# 8. حلقة المحادثة
# --------------------------------------------------------------------------
print("\n🤖 Dental Chatbot (RAG + GPT‑5‑nano + Fallback) جاهز. اكتب 'خروج' لإنهاء.\n")

while True:
    query = input("📝 سؤالك: ")
    if query.lower() in ["خروج", "exit", "quit"]:
        print("👋 إلى اللقاء!")
        break

    answer = dental_bot(query)
    print(f"\n🤖 الجواب: {answer}\n" + "-"*60)