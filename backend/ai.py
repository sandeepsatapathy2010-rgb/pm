import os

import httpx

URL = "https://openrouter.ai/api/v1/chat/completions"
MODEL = "openai/gpt-oss-120b"
TIMEOUT_SECONDS = 60


class AIError(Exception):
    """The AI could not answer. The message is safe to show to users."""


def ask(messages: list[dict[str, str]]) -> str:
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise AIError("OPENROUTER_API_KEY is not set")

    try:
        response = httpx.post(
            URL,
            headers={"Authorization": f"Bearer {api_key}"},
            json={"model": MODEL, "messages": messages},
            timeout=TIMEOUT_SECONDS,
        )
    except httpx.TimeoutException as error:
        raise AIError("OpenRouter took too long to answer") from error
    except httpx.HTTPError as error:
        raise AIError("Could not reach OpenRouter") from error

    if response.status_code == 401:
        raise AIError("OpenRouter rejected the API key")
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
