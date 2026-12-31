import json
from collections.abc import Callable

import httpx
import pytest

from backend import ai

KEY = "test-secret-key"
QUESTION = [{"role": "user", "content": "What is 2 + 2?"}]
Handler = Callable[[httpx.Request], httpx.Response]


def answer(content: str | None) -> httpx.Response:
    return httpx.Response(200, json={"choices": [{"message": {"content": content}}]})


@pytest.fixture
def openrouter(monkeypatch: pytest.MonkeyPatch) -> Callable[[Handler], None]:
    """Replace the network with a handler."""
    monkeypatch.setenv("OPENROUTER_API_KEY", KEY)

    def use(handler: Handler) -> None:
        client = httpx.Client(transport=httpx.MockTransport(handler))
        monkeypatch.setattr(httpx, "post", client.post)

    return use


def test_ask_sends_the_question_and_returns_the_answer(openrouter) -> None:
    requests: list[httpx.Request] = []

    def handler(request: httpx.Request) -> httpx.Response:
        requests.append(request)
        return answer("4")

    openrouter(handler)

    assert ai.ask(QUESTION) == "4"
    assert str(requests[0].url) == "https://openrouter.ai/api/v1/chat/completions"
    assert requests[0].headers["authorization"] == f"Bearer {KEY}"
    assert json.loads(requests[0].content) == {
        "model": "openai/gpt-oss-120b",
        "messages": QUESTION,
        "max_tokens": 4000,
    }


def test_ask_requires_the_schema_when_given(openrouter) -> None:
    bodies = []

    def handler(request: httpx.Request) -> httpx.Response:
        bodies.append(json.loads(request.content))
        return answer("{}")

    openrouter(handler)
    ai.ask(QUESTION, {"type": "object"})

    assert bodies[0]["response_format"]["json_schema"] == {
        "name": "answer",
        "strict": True,
        "schema": {"type": "object"},
    }
    assert bodies[0]["provider"] == {"require_parameters": True}


@pytest.mark.parametrize("value", [None, ""])
def test_missing_key_fails_without_a_request(
    openrouter, monkeypatch: pytest.MonkeyPatch, value: str | None
) -> None:
    openrouter(lambda request: pytest.fail("A request was sent"))
    if value is None:
        monkeypatch.delenv("OPENROUTER_API_KEY")
    else:
        monkeypatch.setenv("OPENROUTER_API_KEY", value)

    with pytest.raises(ai.AIError, match="OPENROUTER_API_KEY is not set"):
        ai.ask(QUESTION)


def raises(error: type[httpx.TransportError]) -> Handler:
    def handler(request: httpx.Request) -> httpx.Response:
        raise error("failed", request=request)

    return handler


@pytest.mark.parametrize(
    ("handler", "message"),
    [
        (lambda _: httpx.Response(401, text=f"bad key {KEY}"), "rejected the API key"),
        (lambda _: httpx.Response(402), "enough credit"),
        (lambda _: httpx.Response(429), "status 429"),
        (lambda _: httpx.Response(500), "status 500"),
        (raises(httpx.ConnectError), "Could not reach"),
        (raises(httpx.ReadTimeout), "too long"),
        (lambda _: httpx.Response(200, text="not json"), "unexpected response"),
        (lambda _: httpx.Response(200, json={"error": {}}), "unexpected response"),
        (lambda _: httpx.Response(200, json={"choices": []}), "unexpected response"),
        (lambda _: answer(None), "empty answer"),
    ],
)
def test_failures_are_clear_and_hide_the_key(
    openrouter, caplog: pytest.LogCaptureFixture, handler: Handler, message: str
) -> None:
    caplog.set_level("DEBUG")
    openrouter(handler)

    with pytest.raises(ai.AIError, match=message) as raised:
        ai.ask(QUESTION)

    assert KEY not in str(raised.value)
    assert KEY not in caplog.text
