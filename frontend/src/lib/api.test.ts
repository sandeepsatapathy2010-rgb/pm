import * as api from "@/lib/api";
import { testBoard } from "@/test/board";

const mockFetch = (response: Response) => {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

describe("api", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ["getBoard", () => api.getBoard(), "GET", "/api/board", undefined],
    ["renameColumn", () => api.renameColumn("col-a", "New"), "PATCH", "/api/columns/col-a", { title: "New" }],
    ["createCard", () => api.createCard("col-a", "T", "D"), "POST", "/api/cards", { columnId: "col-a", title: "T", details: "D" }],
    ["updateCard", () => api.updateCard("card-1", "T", "D"), "PUT", "/api/cards/card-1", { title: "T", details: "D" }],
    ["moveCard", () => api.moveCard("card-1", "col-b", 2), "POST", "/api/cards/card-1/move", { columnId: "col-b", position: 2 }],
    ["deleteCard", () => api.deleteCard("card-1"), "DELETE", "/api/cards/card-1", undefined],
  ])("%s sends its request and returns the board", async (_, call, method, url, body) => {
    const fetchMock = mockFetch(Response.json(testBoard));

    expect(await call()).toEqual(testBoard);

    const [requestedUrl, init] = fetchMock.mock.calls[0];
    expect(requestedUrl).toBe(url);
    expect(init?.method).toBe(method);
    expect(init?.body).toBe(body && JSON.stringify(body));
  });

  it("tells an expired session apart from other errors", async () => {
    mockFetch(new Response(null, { status: 401 }));
    expect(api.isSessionExpired(await api.getBoard().catch((error) => error))).toBe(true);

    mockFetch(new Response(null, { status: 500 }));
    expect(api.isSessionExpired(await api.getBoard().catch((error) => error))).toBe(false);
  });
});
