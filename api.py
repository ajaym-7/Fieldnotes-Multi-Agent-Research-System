import asyncio
import json
import logging
import os
from collections.abc import AsyncIterator
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

logger = logging.getLogger(__name__)
app = FastAPI(title="Research Assistant API")

cors_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173",
    ).split(",")
    if origin.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ResearchRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=300)
    context: str = Field(default="", max_length=30000)


def _sse(event: dict[str, Any]) -> str:
    return f"data: {json.dumps(event)}\n\n"


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/")
async def root():
    return {
        "message": "Fieldnotes API is running!",
        "status": "healthy"
    }


@app.post("/api/research")
async def research(request: ResearchRequest) -> StreamingResponse:
    async def stream() -> AsyncIterator[str]:
        events: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        loop = asyncio.get_running_loop()
        active_stage: str | None = None

        def progress(stage: str, status: str) -> None:
            nonlocal active_stage
            active_stage = stage
            asyncio.run_coroutine_threadsafe(
                events.put({"type": "progress", "stage": stage, "status": status}),
                loop,
            ).result()

        async def execute_pipeline() -> None:
            try:
                from src.pipelines.pipeline import run_research_pipeline

                result = await asyncio.to_thread(
                    run_research_pipeline,
                    request.topic,
                    request.context,
                    progress,
                )
            except Exception as exc:
                logger.exception("Research pipeline failed")
                await events.put({
                    "type": "error",
                    "stage": active_stage,
                    "message": str(exc),
                })
            else:
                await events.put({"type": "complete", "result": result})

        task = asyncio.create_task(execute_pipeline())
        try:
            while True:
                event = await events.get()
                yield _sse(event)
                if event["type"] in {"complete", "error"}:
                    break
        finally:
            await task

    return StreamingResponse(
        stream(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )
