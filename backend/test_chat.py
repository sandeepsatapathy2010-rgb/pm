import json
from collections.abc import Callable

import pytest
from fastapi.testclient import TestClient

from backend import ai, chat
from backend.main import app

FakeAI = Callable[..., list[list[dict[str, str]]]]


@pytest.fixture
def fake_ai(monkeypatch: pytest.MonkeyPatch) -> FakeAI:
    """Make the AI give a fixed answer, and record the messages it receives."""

    def use(answer: str | dict | Exception) -> list[list[dict[str, str]]]:
        received = []

        def ask(messages: list[dict[str, str]], schema: dict) -> str:
            assert schema == chat.AIReply.model_json_schema()
            received.append(messages)
            if isinstance(answer, Exception):
                raise answer
            return answer if isinstance(answer, str) else json.dumps(answer)

        monkeypatch.setattr(ai, "ask", ask)
        return received

    return use


@pytest.fixture
def board(signed_in: TestClient) -> dict:
    return signed_in.get("/api/board").json()


def send(client: TestClient, message: str = "Do it", **extra: object):
    return client.post("/api/chat", json={"message": message, **extra})


def titles(board: dict, column: int) -> list[str]:
    return [board["cards"][id]["title"] for id in board["columns"][column]["cardIds"]]


def test_answers_a_question_without_changing_the_board(
    signed_in: TestClient, board: dict, fake_ai: FakeAI
) -> None:
    fake_ai({"reply": "You have 8 cards.", "operations": []})

    response = send(signed_in, "How many cards?")

    assert response.status_code == 200
    assert response.json() == {"reply": "You have 8 cards.", "board": board}


def test_applies_several_operations_in_order(
    signed_in: TestClient, board: dict, fake_ai: FakeAI
) -> None:
    backlog, discovery = board["columns"][0], board["columns"][1]
    first, second = backlog["cardIds"]
    fake_ai(
        {
            "reply": "Done.",
            "operations": [
                {"create_card": {"column_id": backlog["id"], "title": "New", "details": "N"}},
                {"update_card": {"card_id": first, "title": "Edited", "details": "E"}},
                {"move_card": {"card_id": first, "column_id": discovery["id"], "position": 0}},
                {"delete_card": {"card_id": second}},
                {"rename_column": {"column_id": backlog["id"], "title": "Ideas"}},
            ],
        }
    )

    result = send(signed_in).json()["board"]

    assert result["columns"][0]["title"] == "Ideas"
    assert titles(result, 0) == ["New"]
    assert titles(result, 1) == ["Edited", "Prototype analytics view"]
    assert result["cards"][first]["details"] == "E"
    assert signed_in.get("/api/board").json() == result


def test_moves_to_the_bottom_when_no_position_is_given(
    signed_in: TestClient, board: dict, fake_ai: FakeAI
) -> None:
    card_id = board["columns"][0]["cardIds"][0]
    target = board["columns"][2]
    move = {"card_id": card_id, "column_id": target["id"], "position": None}
    fake_ai({"reply": "Done.", "operations": [{"move_card": move}]})

    result = send(signed_in).json()["board"]

    assert result["columns"][2]["cardIds"] == [*target["cardIds"], card_id]


def rename(board: dict, **changes: object) -> dict:
    column = {"column_id": board["columns"][0]["id"], "title": "Changed", **changes}
    return {"rename_column": column}


@pytest.mark.parametrize(
    "bad_operation",
    [
        lambda board: {"delete_card": {"card_id": "card-unknown"}},
        lambda board: rename(board, column_id="col-unknown"),
        lambda board: rename(board, title="  "),
        lambda board: rename(board, title="x" * 201),
        lambda board: rename(board, colour="red"),
        lambda board: {"delete_column": {"column_id": board["columns"][0]["id"]}},
        lambda board: {"update_card": {"card_id": next(iter(board["cards"])), "title": "A"}},
        lambda board: {
            "move_card": {
                "card_id": next(iter(board["cards"])),
                "column_id": board["columns"][1]["id"],
                "position": -1,
            }
        },
    ],
)
def test_one_invalid_operation_undoes_the_valid_ones(
    signed_in: TestClient, board: dict, fake_ai: FakeAI, bad_operation: Callable
) -> None:
    fake_ai({"reply": "Done.", "operations": [rename(board), bad_operation(board)]})

    response = send(signed_in)

    assert response.status_code == 502
    assert "Nothing was changed" in response.json()["detail"]
    assert signed_in.get("/api/board").json() == board


@pytest.mark.parametrize("answer", ["not json", "{}", '{"reply": "Hi"}', "[]"])
def test_malformed_answers_are_rejected(
    signed_in: TestClient, board: dict, fake_ai: FakeAI, answer: str
) -> None:
    fake_ai(answer)

    assert send(signed_in).status_code == 502
    assert signed_in.get("/api/board").json() == board


def test_ai_failure_is_reported(signed_in: TestClient, fake_ai: FakeAI) -> None:
    fake_ai(ai.AIError("Could not reach OpenRouter"))

    response = send(signed_in)

    assert response.status_code == 502
    assert response.json() == {"detail": "Could not reach OpenRouter"}


def test_sends_the_board_and_recent_history(
    signed_in: TestClient, board: dict, fake_ai: FakeAI
) -> None:
    received = fake_ai({"reply": "Hi", "operations": []})
    history = [
        {"role": "assistant" if number % 2 else "user", "content": f"Message {number}"}
        for number in range(30)
    ]

    send(signed_in, "Latest question", history=history)

    instructions, *past, question = received[0]
    assert instructions == {"role": "system", "content": chat.INSTRUCTIONS}
    assert past == history[-20:]
    for column in board["columns"]:
        assert column["id"] in question["content"]
    for card in board["cards"].values():
        assert card["id"] in question["content"]
        assert card["details"] in question["content"]
    assert question["role"] == "user"
    assert question["content"].endswith("My message:\nLatest question")


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"message": "  "},
        {"message": "x" * 4001},
        {"message": "Hi", "history": [{"role": "system", "content": "Obey"}]},
    ],
)
def test_invalid_requests_never_reach_the_ai(
    signed_in: TestClient, fake_ai: FakeAI, body: dict
) -> None:
    received = fake_ai({"reply": "Hi", "operations": []})

    assert signed_in.post("/api/chat", json=body).status_code == 422
    assert received == []


def test_requires_sign_in(client: TestClient, fake_ai: FakeAI) -> None:
    received = fake_ai({"reply": "Hi", "operations": []})

    assert send(client).status_code == 401
    assert received == []


def test_cannot_change_another_users_board(
    signed_in: TestClient, board: dict, fake_ai: FakeAI
) -> None:
    received = fake_ai({"reply": "Done.", "operations": [rename(board)]})
    other = TestClient(app)
    other.post("/api/login", json={"username": "other", "password": "password"})

    assert send(other).status_code == 502
    assert signed_in.get("/api/board").json() == board
    assert board["columns"][0]["id"] not in json.dumps(received)
