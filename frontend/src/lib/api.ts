import type { BoardData } from "@/lib/kanban";

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`Request failed with status ${status}`);
  }
}

export const isSessionExpired = (error: unknown) =>
  error instanceof ApiError && error.status === 401;

// Every board route returns the whole saved board.
const request = async (method: string, path: string, body?: object) => {
  const response = await fetch(`/api/${path}`, {
    method,
    headers: body && { "Content-Type": "application/json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) {
    throw new ApiError(response.status);
  }
  return (await response.json()) as BoardData;
};

export const getBoard = () => request("GET", "board");

export const renameColumn = (columnId: string, title: string) =>
  request("PATCH", `columns/${columnId}`, { title });

export const createCard = (columnId: string, title: string, details: string) =>
  request("POST", "cards", { columnId, title, details });

export const updateCard = (cardId: string, title: string, details: string) =>
  request("PUT", `cards/${cardId}`, { title, details });

export const moveCard = (cardId: string, columnId: string, position: number) =>
  request("POST", `cards/${cardId}/move`, { columnId, position });

export const deleteCard = (cardId: string) => request("DELETE", `cards/${cardId}`);
