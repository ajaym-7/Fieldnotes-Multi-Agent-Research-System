# Fieldnotes — Multi-Agent Research System

Fieldnotes turns a research question into a sourced brief. Its React interface
streams progress through search, source reading, report writing, and review.
Chats are saved in the browser and can be continued with earlier findings as
context.

![Fieldnotes](assets/Architecture%20multi%20agent%20research%20system.svg)

## Technologies

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **API:** Python, FastAPI, Uvicorn, Server-Sent Events (SSE)
- **Agents and language model:** LangChain, Gemini (`langchain-google-genai`)
- **Search and extraction:** Tavily, Requests, Trafilatura, Readability, Beautiful Soup

## Architecture

```text
React UI (Vite)
  └─ POST /api/research; receives progress and results over SSE
       └─ FastAPI (api.py)
            └─ Research pipeline
                 ├─ Search agent ── Tavily web search
                 ├─ Scraper agent ── fetch and extract web pages
                 ├─ Writer chain ── produce the research brief
                 └─ Critic chain ── review the brief
                      └─ Gemini
```

The UI stores chat history in browser local storage. API credentials stay in
the backend environment; do not put them in frontend code.

## Install and run

### 1. Configure the backend

From the repository root, create and activate a virtual environment and install
the Python dependencies:

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Create a `.env` file in the repository root with your API keys:

```dotenv
GEMINI_API_KEY=your_gemini_api_key
TAVILY_API_KEY=your_tavily_api_key
```

### 2. Start the backend

In a terminal opened at the **repository root**:

```powershell
.\venv\Scripts\Activate.ps1
python -m uvicorn api:app --reload --port 8000
```

### 3. Start the frontend

In a **separate terminal**:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`). The
frontend proxies `/api` requests to the backend at `http://127.0.0.1:8000`.
Keep both terminals running while using the app.
