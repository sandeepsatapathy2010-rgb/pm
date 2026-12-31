import sqlite3
from typing import Annotated

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from backend.auth import CurrentUser
from backend.database import new_id, transaction

Title = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
]
Details = Annotated[str, StringConstraints(strip_whitespace=True, max_length=5000)]


class Card(BaseModel):
    id: str
    title: str
    details: str


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class Board(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]


class RequestModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ColumnRename(RequestModel):
    title: Title


class CardCreate(RequestModel):
    columnId: str
    title: Title
    details: Details = ""


class CardUpdate(RequestModel):
    title: Title
    details: Details


LAST_POSITION = 1_000_000


class CardMove(RequestModel):
    columnId: str
    # The card's index in the target column once the move is done. Values past
    # the end place the card last.
    position: Annotated[int, Field(ge=0, le=LAST_POSITION)]


def read_board(db: sqlite3.Connection, username: str) -> Board:
    columns = {
        row["id"]: Column(id=row["id"], title=row["title"], cardIds=[])
        for row in db.execute(
            "SELECT columns.id, columns.title FROM columns"
            " JOIN boards ON boards.id = columns.board_id"
            " JOIN users ON users.id = boards.user_id"
            " WHERE users.username = ? ORDER BY columns.position",
            (username,),
        )
    }
    cards = {}
    for column in columns.values():
        for row in db.execute(
            "SELECT id, title, details FROM cards WHERE column_id = ?"
            " ORDER BY position",
            (column.id,),
        ):
            cards[row["id"]] = Card(**row)
            column.cardIds.append(row["id"])
    return Board(columns=list(columns.values()), cards=cards)


def find_column(db: sqlite3.Connection, username: str, column_id: str) -> Column:
    for column in read_board(db, username).columns:
        if column.id == column_id:
            return column
    raise HTTPException(status_code=404, detail="Column not found")


def find_card_column(db: sqlite3.Connection, username: str, card_id: str) -> Column:
    for column in read_board(db, username).columns:
        if card_id in column.cardIds:
            return column
    raise HTTPException(status_code=404, detail="Card not found")


def save_order(db: sqlite3.Connection, column: Column) -> None:
    db.executemany(
        "UPDATE cards SET column_id = ?, position = ? WHERE id = ?",
        [(column.id, index, card_id) for index, card_id in enumerate(column.cardIds)],
    )


def rename_column(
    db: sqlite3.Connection, username: str, column_id: str, title: str
) -> None:
    column = find_column(db, username, column_id)
    db.execute("UPDATE columns SET title = ? WHERE id = ?", (title, column.id))


def create_card(db: sqlite3.Connection, username: str, card: CardCreate) -> None:
    column = find_column(db, username, card.columnId)
    db.execute(
        "INSERT INTO cards (id, column_id, title, details, position)"
        " VALUES (?, ?, ?, ?, ?)",
        (new_id("card"), column.id, card.title, card.details, len(column.cardIds)),
    )


def update_card(
    db: sqlite3.Connection, username: str, card_id: str, card: CardUpdate
) -> None:
    find_card_column(db, username, card_id)
    db.execute(
        "UPDATE cards SET title = ?, details = ?, updated_at = CURRENT_TIMESTAMP"
        " WHERE id = ?",
        (card.title, card.details, card_id),
    )


def move_card(
    db: sqlite3.Connection, username: str, card_id: str, move: CardMove
) -> None:
    source = find_card_column(db, username, card_id)
    target = find_column(db, username, move.columnId)
    if target.id == source.id:
        target = source
    source.cardIds.remove(card_id)
    target.cardIds.insert(move.position, card_id)
    save_order(db, source)
    save_order(db, target)
    db.execute(
        "UPDATE cards SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", (card_id,)
    )


def delete_card(db: sqlite3.Connection, username: str, card_id: str) -> None:
    column = find_card_column(db, username, card_id)
    db.execute("DELETE FROM cards WHERE id = ?", (card_id,))
    column.cardIds.remove(card_id)
    save_order(db, column)


# Every change returns the whole board, so clients always have the saved state.
router = APIRouter(prefix="/api")


@router.get("/board")
def get_board(user: CurrentUser) -> Board:
    with transaction() as db:
        return read_board(db, user.username)


@router.patch("/columns/{column_id}")
def patch_column(column_id: str, column: ColumnRename, user: CurrentUser) -> Board:
    with transaction() as db:
        rename_column(db, user.username, column_id, column.title)
        return read_board(db, user.username)


@router.post("/cards", status_code=201)
def post_card(card: CardCreate, user: CurrentUser) -> Board:
    with transaction() as db:
        create_card(db, user.username, card)
        return read_board(db, user.username)


@router.put("/cards/{card_id}")
def put_card(card_id: str, card: CardUpdate, user: CurrentUser) -> Board:
    with transaction() as db:
        update_card(db, user.username, card_id, card)
        return read_board(db, user.username)


@router.post("/cards/{card_id}/move")
def post_card_move(card_id: str, move: CardMove, user: CurrentUser) -> Board:
    with transaction() as db:
        move_card(db, user.username, card_id, move)
        return read_board(db, user.username)


@router.delete("/cards/{card_id}")
def remove_card(card_id: str, user: CurrentUser) -> Board:
    with transaction() as db:
        delete_card(db, user.username, card_id)
        return read_board(db, user.username)
