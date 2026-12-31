import os
from typing import Any

import httpx

URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "openai/gpt-oss-120b"
TIMEOUT_SECONDS = 60
# Caps the cost of a single answer, including the model's reasoning.
MAX_TOKENS = 4000


class AIError(Exception):
    """The AI could not answer. The message is safe to show to users."""


def ask(messages: list[dict[str, str]], schema: dict[str, Any] | None = None) -> str:
    """Return the model's answer, as JSON matching the schema if one is given."""
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise AIError("OPENROUTER_API_KEY is not set")

    body: dict[str, Any] = {
        "model": MODEL,
        "messages": messages,
        "max_tokens": MAX_TOKENS,
    }
    if schema:
        body["response_format"] = {
            "type": "json_schema",
            "json_schema": {"name": "answer", "strict": True, "schema": schema},
        }
        # Only use providers that enforce the schema.
        body["provider"] = {"require_parameters": True}

    try:
        response = httpx.post(
            URL,
            headers={"Authorization": f"Bearer {api_key}"},
            json=body,
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.TimeoutException as error:
        raise AIError("OpenRouter took too long to answer") from error
    except httpx.HTTPError as error:
        raise AIError("Could not reach OpenRouter") from error

    if response.status_code == 401:
        raise AIError("OpenRouter rejected the API key")
    if response.status_code == 402:
        raise AIError("The OpenRouter account does not have enough credit")
    if response.is_error:
        raise AIError(f"OpenRouter returned status {response.status_code}")

    # OpenRouter can report a model failure in the body of a 200 response.
    try:
        answer = response.json()["choices"][0]["message"]["content"]
    except (ValueError, LookupError, TypeError) as error:
        raise AIError("OpenRouter returned an unexpected response") from error
    if not answer:
        raise AIError("OpenRouter returned an empty answer")
    return answer


if __name__ == "__main__":
    # A connectivity check: prints 4 when the key and model work.
    try:
        print(ask([{"role": "user", "content": "What is 2 + 2? Reply with the number only."}]))
    except AIError as error:
        raise SystemExit(f"AI check failed: {error}") from None
