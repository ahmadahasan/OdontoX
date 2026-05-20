import os
from dotenv import load_dotenv
from langchain_google_community import GoogleDriveLoader
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from google.oauth2 import service_account
from langchain_core.documents import Document

# --- Initial settings ---
load_dotenv()
persist_directory = "./chroma_db"
DRIVE_FOLDER_ID = "1ene8sLwYOnfPNckptUSNLdFKXM6J-0_5"
SERVICE_ACCOUNT_JSON = "service_account.json"

# --- Load Google Drive data ---
print(f"Loading documents from Google Drive folder: {DRIVE_FOLDER_ID}...")
creds = service_account.Credentials.from_service_account_file(
    SERVICE_ACCOUNT_JSON,
    scopes=["https://www.googleapis.com/auth/drive.readonly"]
)
loader = GoogleDriveLoader(
    folder_id=DRIVE_FOLDER_ID,
    recursive=False,
    credentials=creds
)
docs = loader.load()
print(f"Successfully loaded {len(docs)} documents.")

# --- Split text into smaller chunks ---
print("Splitting documents into smaller chunks...")


def simple_split_documents(docs, chunk_size=1000, chunk_overlap=200):
    splits = []
    for doc in docs:
        text = doc.page_content
        metadata = doc.metadata
        start = 0
        while start < len(text):
            end = min(start + chunk_size, len(text))
            chunk_text = text[start:end]
            splits.append(Document(page_content=chunk_text, metadata=metadata))
            start += chunk_size - chunk_overlap
            if start >= len(text):
                break
    return splits


splits = simple_split_documents(docs)
print(f"Split into {len(splits)} chunks.")

# --- Load HuggingFace embedding model ---
print("Loading HuggingFace multilingual embedding model...")
embedding_model = HuggingFaceEmbeddings(
    model_name="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
)

# --- Create vector store and save ---
print("Creating and saving the vector store in batches...")

batch_size = 2000
for i in range(0, len(splits), batch_size):
    batch = splits[i:i+batch_size]
    print(f"Processing batch {i//batch_size+1}/{(len(splits)//batch_size)+1} "
          f"({len(batch)} chunks)...")

    vectorstore = Chroma.from_documents(
        documents=batch,
        embedding=embedding_model,
        persist_directory=persist_directory
    )
    print(f"Batch {i//batch_size+1} saved to {persist_directory}")

print("Database has been built successfully!")
print(f"The new database is saved in the '{persist_directory}' directory.")
