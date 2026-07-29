import uuid
from typing import Dict, Optional
import chromadb
from sentence_transformers import SentenceTransformer

# Free local embedding model — runs on your machine, no API needed
print("Loading embedding model...")
embedder = SentenceTransformer("all-MiniLM-L6-v2")
print("Embedding model ready.")

# ChromaDB stores everything locally in a folder called zfield_db
client = chromadb.PersistentClient(path="./zfield_db")
collection = client.get_or_create_collection("zfield_farming")


def ingest_text(text: str, source: str = "unknown", metadata: Optional[Dict] = None):
    """Add any text to the knowledge base."""
    if metadata is None:
        metadata = {}

    if not text or not text.strip():
        return {"status": "empty", "chunks": 0}

    # Split into chunks of 500 characters with overlap
    chunk_size = 500
    overlap = 100
    chunks = []

    for i in range(0, len(text), chunk_size - overlap):
        chunk = text[i : i + chunk_size].strip()
        if len(chunk) > 50:
            chunks.append(chunk)

    if not chunks:
        return {"status": "no content", "chunks": 0}

    # Create embeddings and store in ChromaDB
    embeddings = embedder.encode(chunks).tolist()

    collection.add(
        documents=chunks,
        embeddings=embeddings,
        ids=[str(uuid.uuid4()) for _ in chunks],
        metadatas=[{"source": source, **metadata} for _ in chunks],
    )

    return {"status": "ingested", "chunks": len(chunks), "source": source}


def search(query: str, n_results: int = 4) -> str:
    """Find the most relevant knowledge for a question."""
    count = collection.count()
    if count == 0:
        return ""  # no knowledge yet, still works without RAG

    query_embedding = embedder.encode([query]).tolist()

    results = collection.query(query_embeddings=query_embedding, n_results=min(n_results, count))

    if not results.get("documents") or not results["documents"][0]:
        return ""

    # Join top results into context string
    context = "\n\n---\n\n".join(results["documents"][0])
    return context


def get_stats() -> dict:
    """Return how many documents are in the knowledge base."""
    return {"total_chunks": collection.count(), "status": "ready"}