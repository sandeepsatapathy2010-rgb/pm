import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AuthGate } from "@/components/AuthGate";
import { testBoard } from "@/test/board";

// Answers auth requests with the given statuses in order, and board requests
// with the test board.
const mockResponses = (...statuses: number[]) => {
  const fetchMock = vi.fn<typeof fetch>(async (url) =>
    url === "/api/board"
      ? Response.json(testBoard)
      : new Response(null, { status: statuses.shift() })
  );
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const submitCredentials = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText("Username"), username);
  await userEvent.type(screen.getByLabelText("Password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
};

const queryBoard = () => screen.queryByTestId("column-col-a");

describe("AuthGate", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the board after a valid sign in", async () => {
    const fetchMock = mockResponses(401, 200);
    render(<AuthGate />);
    expect(queryBoard()).not.toBeInTheDocument();

    await submitCredentials("user", "password");

    expect(await screen.findByTestId("column-col-a")).toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toBe("/api/login");
    expect(fetchMock.mock.calls[1][1]?.body).toBe(
      JSON.stringify({ username: "user", password: "password" })
    );
  });

  it("rejects invalid credentials", async () => {
    mockResponses(401, 401);
    render(<AuthGate />);
    await submitCredentials("user", "wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent(/incorrect/i);
    expect(queryBoard()).not.toBeInTheDocument();
  });

  it("reports a server failure separately from bad credentials", async () => {
    mockResponses(401, 500);
    render(<AuthGate />);
    await submitCredentials("user", "password");
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not reach/i);
  });

  it("restores an existing session and signs out", async () => {
    mockResponses(200, 204);
    render(<AuthGate />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
    expect(queryBoard()).not.toBeInTheDocument();
  });

  it("returns to sign in when the session has expired", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async (url) =>
        new Response(null, { status: url === "/api/me" ? 200 : 401 })
      )
    );
    render(<AuthGate />);
    expect(await screen.findByLabelText("Username")).toBeInTheDocument();
  });

  it("stays signed in when sign out fails", async () => {
    mockResponses(200, 500);
    render(<AuthGate />);
    await userEvent.click(await screen.findByRole("button", { name: "Sign out" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not sign out/i);
    expect(await screen.findByTestId("column-col-a")).toBeInTheDocument();
  });
});
