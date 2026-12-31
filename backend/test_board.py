import json
import sqlite3
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from backend import database
from backend.main import app


def get_board(client: TestClient) -> dict:
    return client.get("/api/board").json()


def titles(board: dict, column: int) -> list[str]:
    return [board["cards"][id]["title"] for id in board["columns"][column]["cardIds"]]


def stored_positions() -> list[list[int]]:
    with database.transaction() as db:
        return [
            [
                row["position"]
                for row in db.execute(
                    "SELECT position FROM cards WHERE column_id = ? ORDER BY position",
                    (column["id"],),
                )
            ]
            for column in db.execute("SELECT id FROM columns").fetchall()
        ]


@pytest.fixture(autouse=True)
def positions_stay_contiguous(client: TestClient):
    yield
    for positions in stored_positions():
        assert positions == list(range(len(positions)))


def test_missing_database_is_created_with_the_sample_board(
    signed_in: TestClient,
) -> None:
    board = get_board(signed_in)

    assert [column["title"] for column in board["columns"]] == [
        "Backlog",
        "Discovery",
        "In Progress",
        "Review",
        "Done",
    ]
    assert [len(column["cardIds"]) for column in board["columns"]] == [2, 1, 2, 1, 2]
    assert len(board["cards"]) == 8


def test_changes_survive_a_restart(signed_in: TestClient) -> None:
    column_id = get_board(signed_in)["columns"][0]["id"]
    saved = signed_in.patch(
        f"/api/columns/{column_id}", json={"title": "Ideas"}
    ).json()

    with TestClient(app, cookies=signed_in.cookies) as restarted:
        assert get_board(restarted) == saved


def test_rename_column(signed_in: TestClient) -> None:
    column_id = get_board(signed_in)["columns"][1]["id"]

    response = signed_in.patch(f"/api/columns/{column_id}", json={"title": " Ideas "})

    assert response.status_code == 200
    assert response.json()["columns"][1]["title"] == "Ideas"
    assert response.json() == get_board(signed_in)


def test_create_card_adds_to_the_end(signed_in: TestClient) -> None:
    column_id = get_board(signed_in)["columns"][0]["id"]

    response = signed_in.post("/api/cards", json={"columnId": column_id, "title": "New"})

    assert response.status_code == 201
    assert titles(response.json(), 0) == [
        "Align roadmap themes",
        "Gather customer signals",
        "New",
    ]
    assert response.json() == get_board(signed_in)


def test_update_card(signed_in: TestClient) -> None:
    card_id = get_board(signed_in)["columns"][0]["cardIds"][0]

    response = signed_in.put(
        f"/api/cards/{card_id}", json={"title": "Edited", "details": ""}
    )

    assert response.status_code == 200
    assert response.json()["cards"][card_id] == {
        "id": card_id,
        "title": "Edited",
        "details": "",
    }
    assert response.json() == get_board(signed_in)


def test_delete_card(signed_in: TestClient) -> None:
    card_id = get_board(signed_in)["columns"][0]["cardIds"][0]

    response = signed_in.delete(f"/api/cards/{card_id}")

    assert response.status_code == 200
    assert card_id not in response.json()["cards"]
    assert titles(response.json(), 0) == ["Gather customer signals"]
    assert signed_in.delete(f"/api/cards/{card_id}").status_code == 404


@pytest.mark.parametrize(
    ("target", "position", "source_after", "target_after"),
    [
        (0, 1, ["B", "A", "C"], ["B", "A", "C"]),
        (0, 2, ["B", "C", "A"], ["B", "C", "A"]),
        (0, 0, ["A", "B", "C"], ["A", "B", "C"]),
        (1, 0, ["B", "C"], ["A", "X"]),
        (1, 1, ["B", "C"], ["X", "A"]),
        (1, 99, ["B", "C"], ["X", "A"]),
    ],
)
def test_move_card(
    signed_in: TestClient,
    target: int,
    position: int,
    source_after: list[str],
    target_after: list[str],
) -> None:
    board = get_board(signed_in)
    for card_id in board["cards"]:
        signed_in.delete(f"/api/cards/{card_id}")
    for column, title in [(0, "A"), (0, "B"), (0, "C"), (1, "X")]:
        board = signed_in.post(
            "/api/cards",
            json={"columnId": board["columns"][column]["id"], "title": title},
        ).json()

    response = signed_in.post(
        f"/api/cards/{board['columns'][0]['cardIds'][0]}/move",
        json={"columnId": board["columns"][target]["id"], "position": position},
    )

    assert response.status_code == 200
    assert titles(response.json(), 0) == source_after
    assert titles(response.json(), target) == target_after
    assert response.json() == get_board(signed_in)


def requests_for(board: dict) -> list[tuple[str, str, dict | None]]:
    column_id = board["columns"][0]["id"]
    card_id = board["columns"][0]["cardIds"][0]
    return [
        ("PATCH", f"/api/columns/{column_id}", {"title": "Taken"}),
        ("POST", "/api/cards", {"columnId": column_id, "title": "Taken"}),
        ("PUT", f"/api/cards/{card_id}", {"title": "Taken", "details": ""}),
        ("POST", f"/api/cards/{card_id}/move", {"columnId": column_id, "position": 0}),
        ("DELETE", f"/api/cards/{card_id}", None),
    ]


def test_board_requires_sign_in(signed_in: TestClient) -> None:
    board = get_board(signed_in)
    signed_in.post("/api/logout")

    assert signed_in.get("/api/board").status_code == 401
    for method, url, body in requests_for(board):
        assert signed_in.request(method, url, json=body).status_code == 401


def test_users_cannot_reach_each_other(signed_in: TestClient) -> None:
    board = get_board(signed_in)
    other = TestClient(app)
    other.post("/api/login", json={"username": "other", "password": "password"})
    other_board = get_board(other)

    assert not board["cards"].keys() & other_board["cards"].keys()
    for method, url, body in requests_for(board):
        assert other.request(method, url, json=body).status_code == 404

    # Moving your own card into someone else's column.
    response = other.post(
        f"/api/cards/{other_board['columns'][0]['cardIds'][0]}/move",
        json={"columnId": board["columns"][0]["id"], "position": 0},
    )
    assert response.status_code == 404
    assert get_board(signed_in) == board
    assert get_board(other) == other_board


@pytest.mark.parametrize(
    ("method", "url", "body"),
    [
        ("PATCH", "/api/columns/{column}", {"title": "  "}),
        ("PATCH", "/api/columns/{column}", {"title": "x" * 201}),
        ("PATCH", "/api/columns/{column}", {}),
        ("POST", "/api/cards", {"columnId": "{column}", "title": ""}),
        ("POST", "/api/cards", {"title": "No column"}),
        ("POST", "/api/cards", {"columnId": "{column}", "title": "A", "extra": 1}),
        ("PUT", "/api/cards/{card}", {"title": "No details"}),
        ("POST", "/api/cards/{card}/move", {"columnId": "{column}", "position": -1}),
        ("POST", "/api/cards/{card}/move", {"columnId": "{column}", "position": "x"}),
    ],
)
def test_malformed_requests_change_nothing(
    signed_in: TestClient, method: str, url: str, body: dict
) -> None:
    board = get_board(signed_in)
    ids = {"{column}": board["columns"][0]["id"], "{card}": next(iter(board["cards"]))}
    payload = json.dumps(body)
    for placeholder, value in ids.items():
        url = url.replace(placeholder, value)
        payload = payload.replace(placeholder, value)

    response = signed_in.request(method, url, content=payload)

    assert response.status_code == 422
    assert get_board(signed_in) == board


def test_concurrent_changes_are_all_kept(signed_in: TestClient) -> None:
    column_id = get_board(signed_in)["columns"][0]["id"]

    def add(number: int) -> int:
        return signed_in.post(
            "/api/cards", json={"columnId": column_id, "title": f"Card {number}"}
        ).status_code

    with ThreadPoolExecutor(max_workers=8) as pool:
        assert set(pool.map(add, range(20))) == {201}

    assert len(get_board(signed_in)["columns"][0]["cardIds"]) == 22


def test_failed_transaction_is_rolled_back(signed_in: TestClient) -> None:
    board = get_board(signed_in)

    with pytest.raises(sqlite3.IntegrityError), database.transaction() as db:
        db.execute("DELETE FROM cards")
        db.execute("UPDATE columns SET title = ''")

    assert get_board(signed_in) == board
