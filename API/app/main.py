# app/main.py
from fastapi import FastAPI
from app.routers import (
    auth,
    channels,
    comments,
    invitations,
    ModLogs,
    scans,
    videos,
    workspaces,
)
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings


app = FastAPI(
    title="YouTube Comments API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_url],
    allow_origin_regex=r"chrome-extension://[a-p]{32}",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(videos.router)
app.include_router(comments.router)
app.include_router(channels.router)
app.include_router(scans.router)
app.include_router(auth.router)
app.include_router(workspaces.router)
app.include_router(invitations.router)
app.include_router(ModLogs.router)
