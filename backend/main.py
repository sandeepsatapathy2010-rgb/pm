from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend import auth, board, chat, database


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    database.initialize(list(auth.USERS))
    yield


app = FastAPI(title="Project Management MVP", lifespan=lifespan)


@app.get("/api/hello")
def hello() -> dict[str, str]:
    return {"message": "Hello from FastAPI"}


app.include_router(auth.router)
app.include_router(board.router)
app.include_router(chat.router)


# Must follow every API route. Without it, unknown API paths reach the static
# files below and return an HTML page.
@app.api_route(
    "/api/{path:path}",
    methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    include_in_schema=False,
)
def unknown_api_route(path: str) -> None:
    raise HTTPException(status_code=404, detail="Not found")


static_dir = Path(__file__).resolve().parent.parent / "frontend" / "out"
if static_dir.is_dir():
    app.mount("/", StaticFiles(directory=static_dir, html=True), name="frontend")
else:
    fallback_file = Path(__file__).resolve().parent / "static" / "index.html"

    @app.get("/", include_in_schema=False)
    def fallback_root() -> FileResponse:
        return FileResponse(fallback_file)
