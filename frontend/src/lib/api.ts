import type { BoardData } from "@/lib/kanban";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message = `Request failed with status ${status}`
  ) {
    super(message);
  }
}

export const isSessionExpired = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

const request = async <T>(method: string, path: string, body?: object) => {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    const problem = await response.json().catch(() => null);
    const detail = typeof problem?.detail === "string" ? problem.detail : undefined;
    throw new ApiError(response.status, detail);
  }
  return (await response.json()) as T;
};

export type ChatMessage = { role: "user" | "assistant"; content: string };

const HISTORY_LIMIT = 20;

export const sendChat = (message: string, history: ChatMessage[]) =>
  request<{ reply: string }>("POST", "chat", {
    message,
    history: history.slice(-HISTORY_LIMIT),
  });

// Every board route returns the whole saved board.
const boardRequest = request<BoardData>;

export const getBoard = () => boardRequest("GET", "board");

export const renameColumn = (columnId: string, title: string) =>
  boardRequest("PATCH", `columns/${columnId}`, { title });

export const createCard = (columnId: string, title: string, details: string) =>
  boardRequest("POST", "cards", { columnId, title, details });

export const updateCard = (cardId: string, title: string, details: string) =>
  boardRequest("PUT", `cards/${cardId}`, { title, details });

export const moveCard = (cardId: string, columnId: string, position: number) =>
  boardRequest("POST", `cards/${cardId}/move`, { columnId, position });

export const deleteCard = (cardId: string) => boardRequest("DELETE", `cards/${cardId}`);
