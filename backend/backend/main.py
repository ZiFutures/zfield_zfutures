from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional
import os
from groq import Groq
from rag import ingest_text, search, get_stats
import pypdf
import io
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(title="ZField Backend")

# Allow your Vercel frontend to call this backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

groq_client = Groq(api_key=os.getenv("GROQ_API_KEY"))

SYSTEM_PROMPT = """You are ZField, an expert agricultural advisor for smallholder farmers in Malawi, Africa.
You have deep knowledge of:
- Local crops: maize, groundnuts, soybeans, beans, cassava, sweet potatoes, tobacco, vegetables
- Local pests: Fall Armyworm, Stalk Borer, Aphids, Whitefly, Grey Leaf Spot
- Malawi soil types and fertilizers: CAN, Urea, D Compound, NPK
- Malawi weather patterns and rainy seasons (Nov-Apr)
- ADMARC and local market prices
- Low-cost and organic farming solutions
- All 28 Malawi districts and their conditions

Always give practical, specific advice using locally available inputs.
If the farmer writes in Chichewa, Chitumbuka, Yao or Lomwe, respond in the same language."""


# ─── REQUEST MODELS ───────────────────────────────────

class ChatRequest(BaseModel):
    message: str
    history: list = []
    language: str = "en"
    farm_context: str = ""

class IngestRequest(BaseModel):
    text: str
    source: str = "manual"
    metadata: dict = {}


# ─── HEALTH CHECK ─────────────────────────────────────

@app.get("/")
async def health():
    stats = get_stats()
    return {
        "status": "ZField backend is running",
        "knowledge_base": stats
    }


# ─── CHAT WITH RAG ────────────────────────────────────

@app.post("/chat")
async def chat(req: ChatRequest):

    # 1. Search knowledge base for relevant context
    context = search(req.message)

    # 2. Language instructions
    lang_instructions = {
        "en":  "Respond in English only.",
        "ny":  "CRITICAL: Respond ENTIRELY in Chichewa (Nyanja) as spoken in Malawi. Pure Chichewa only, no Swahili or other languages.",
        "tum": "CRITICAL: Respond ENTIRELY in Chitumbuka as spoken in Northern Malawi. Pure Chitumbuka only.",
        "yao": "CRITICAL: Respond ENTIRELY in Yao as spoken in Southern Malawi. Pure Yao only.",
        "lom": "CRITICAL: Respond ENTIRELY in Lomwe as spoken in Southern Malawi. Pure Lomwe only.",
    }
    lang_instruction = lang_instructions.get(req.language, lang_instructions["en"])

    # 3. Build final system prompt
    system = SYSTEM_PROMPT
    if req.farm_context:
        system += f"\n\nFarmer profile: {req.farm_context}"
    if context:
        system += f"\n\nRelevant knowledge from ZField database:\n{context}"
    system += f"\n\n{lang_instruction}"

    # 4. Build message history
    messages = []
    for h in req.history[-10:]:
        messages.append({"role": h["role"], "content": h["content"]})
    messages.append({"role": "user", "content": req.message})

    # 5. Call Groq LLaMA
    response = groq_client.chat.completions.create(
        model="llama-3.3-70b-versatile",
        messages=[{"role": "system", "content": system}] + messages,
        max_tokens=800,
        temperature=0.7,
    )

    reply = response.choices[0].message.content

    # 6. Auto-ingest Q&A back into knowledge base so ZField learns
    qa_text = f"Question: {req.message}\nAnswer: {reply}"
    ingest_text(qa_text, source="chat_qa")

    return {
        "reply": reply,
        "context_used": bool(context),
        "language": req.language
    }


# ─── INGEST: plain text ────────────────────────────────

@app.post("/rag/ingest")
async def ingest(req: IngestRequest):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")
    result = ingest_text(req.text, source=req.source, metadata=req.metadata)
    return result


# ─── INGEST: PDF upload ────────────────────────────────

@app.post("/rag/ingest-pdf")
async def ingest_pdf(file: UploadFile = File(...)):
    if not file.filename.endswith('.pdf'):
        raise HTTPException(status_code=400, detail="Only PDF files accepted")

    contents = await file.read()
    reader = pypdf.PdfReader(io.BytesIO(contents))

    full_text = ""
    for page in reader.pages:
        text = page.extract_text()
        if text:
            full_text += text + "\n"

    if not full_text.strip():
        raise HTTPException(status_code=400, detail="Could not extract text from PDF")

    result = ingest_text(full_text, source=file.filename)
    return result


# ─── INGEST: community post ────────────────────────────────

@app.post("/rag/ingest-community")
async def ingest_community(req: IngestRequest):
    """Called automatically when someone posts in the community."""
    result = ingest_text(
        req.text,
        source="community",
        metadata={"type": "community_post", **req.metadata}
    )
    return result


# ─── KNOWLEDGE BASE STATS ─────────────────────────────

@app.get("/rag/stats")
async def rag_stats():
    return get_stats()