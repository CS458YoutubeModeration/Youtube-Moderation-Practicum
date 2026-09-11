import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "DB/data"
DATA_DIR.mkdir(exist_ok=True)

DATABASE_URL = f"sqlite:///{DATA_DIR / 'youtube_comments.db'}"
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY")
WKHTML_TO_PDF_PATH = os.getenv("WKHTML_TO_PDF_PATH")
