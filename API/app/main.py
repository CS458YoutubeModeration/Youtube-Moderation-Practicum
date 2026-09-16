from fastapi import FastAPI
from app.routers import comments, videos


app = FastAPI(
    title="YouTube Comments API",
    version="0.1.0",
)


app.include_router(videos.router)
app.include_router(comments.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}