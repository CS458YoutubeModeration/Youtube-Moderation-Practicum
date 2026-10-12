from fastapi import FastAPI
from app.routers import comments, videos
from fastapi.middleware.cors import CORSMiddleware


app = FastAPI(
    title="YouTube Comments API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(videos.router)
app.include_router(comments.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}