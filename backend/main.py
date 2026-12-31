from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

app = FastAPI(title="Project Management MVP")


@app.get("/api/hello")
def hello() -> dict[str, str]:
    return {"message": "Hello from FastAPI"}


static_dir = Path(__file__).resolve().parent.parent / "frontend" / "out"
if static_dir.is_dir():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
else:
    fallback_file = Path(__file__).resolve().parent / "static" / "index.html"

    @app.get("/", include_in_schema=False)
    def fallback_root() -> FileResponse:
        return FileResponse(fallback_file)
