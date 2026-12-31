import secrets
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

DATABASE_PATH = Path(__file__).resolve().parent.parent / "data" / "app.db"
SCHEMA_VERSION = 1

# The design is documented in docs/DATABASE.md and docs/schema.json.
SCHEMA = [
    """
    CREATE TABLE users (
        id INTEGER PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
    """,
    """
    CREATE TABLE boards (
        id INTEGER PRIMARY KEY,
        user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
    )
    """,
    """
    CREATE TABLE columns (
        id TEXT PRIMARY KEY NOT NULL,
        board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
        title TEXT NOT NULL CHECK (length(trim(title)) > 0),
        position INTEGER NOT NULL CHECK (position BETWEEN 0 AND 4),
        UNIQUE (board_id, position)
    )
    """,
    """
    CREATE TABLE cards (
        id TEXT PRIMARY KEY NOT NULL,
        column_id TEXT NOT NULL REFERENCES columns(id) ON DELETE CASCADE,
        title TEXT NOT NULL CHECK (length(trim(title)) > 0),
        details TEXT NOT NULL DEFAULT '',
        position INTEGER NOT NULL CHECK (position >= 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
    """,
    "CREATE INDEX cards_by_column ON cards (column_id, position)",
]

SAMPLE_BOARD = [
    (
        "Backlog",
        [
            (
                "Align roadmap themes",
                "Draft quarterly themes with impact statements and metrics.",
            ),
            (
                "Gather customer signals",
                "Review support tags, sales notes, and churn feedback.",
            ),
        ],
    ),
    (
        "Discovery",
        [
            (
                "Prototype analytics view",
                "Sketch initial dashboard layout and key drill-downs.",
            ),
        ],
    ),
    (
        "In Progress",
        [
            (
                "Refine status language",
                "Standardize column labels and tone across the board.",
            ),
            (
                "Design card layout",
                "Add hierarchy and spacing for scanning dense lists.",
            ),
        ],
    ),
    (
        "Review",
        [("QA micro-interactions", "Verify hover, focus, and loading states.")],
    ),
    (
        "Done",
        [
            (
                "Ship marketing page",
                "Final copy approved and asset pack delivered.",
            ),
            (
                "Close onboarding sprint",
                "Document release notes and share internally.",
            ),
        ],
    ),
]


def new_id(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(4)}"


@contextmanager
def transaction() -> Iterator[sqlite3.Connection]:
    """Commit everything in the block together, or nothing if it raises."""
    db = sqlite3.connect(DATABASE_PATH, isolation_level=None)
    db.row_factory = sqlite3.Row
    try:
        db.execute("PRAGMA foreign_keys = ON")
        # Take the write lock up front so concurrent requests cannot read the
        # same card order and then overwrite each other.
        db.execute("BEGIN IMMEDIATE")
        try:
            yield db
        except BaseException:
            db.execute("ROLLBACK")
            raise
        db.execute("COMMIT")
    finally:
        db.close()


def create_user(db: sqlite3.Connection, username: str) -> None:
    user_id = db.execute(
        "INSERT INTO users (username) VALUES (?)", (username,)
    ).lastrowid
    board_id = db.execute(
        "INSERT INTO boards (user_id) VALUES (?)", (user_id,)
    ).lastrowid
    for column_position, (column_title, cards) in enumerate(SAMPLE_BOARD):
        column_id = new_id("col")
        db.execute(
            "INSERT INTO columns (id, board_id, title, position) VALUES (?, ?, ?, ?)",
            (column_id, board_id, column_title, column_position),
        )
        for card_position, (title, details) in enumerate(cards):
            db.execute(
                "INSERT INTO cards (id, column_id, title, details, position)"
                " VALUES (?, ?, ?, ?, ?)",
                (new_id("card"), column_id, title, details, card_position),
            )


def initialize(usernames: list[str]) -> None:
    DATABASE_PATH.parent.mkdir(exist_ok=True)
    with transaction() as db:
        if db.execute("PRAGMA user_version").fetchone()[0] == SCHEMA_VERSION:
            return
        for statement in SCHEMA:
            db.execute(statement)
        for username in usernames:
            create_user(db, username)
        db.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
