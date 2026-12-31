import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { KanbanBoard } from "@/components/KanbanBoard";
import * as api from "@/lib/api";
import type { BoardData } from "@/lib/kanban";
import { testBoard } from "@/test/board";

vi.mock("@/lib/api", async (importOriginal) => {
  const original = await importOriginal<typeof api>();
  return {
    ...original,
    getBoard: vi.fn(),
    renameColumn: vi.fn(),
    createCard: vi.fn(),
    updateCard: vi.fn(),
    deleteCard: vi.fn(),
  };
});

const withFirstCard = (title: string): BoardData => ({
  ...testBoard,
  cards: { ...testBoard.cards, "card-1": { ...testBoard.cards["card-1"], title } },
});

const renderBoard = async () => {
  const onSessionExpired = vi.fn();
  render(<KanbanBoard onSignOut={() => {}} onSessionExpired={onSessionExpired} />);
  await screen.findByText("First card");
  return { onSessionExpired };
};

const backlog = () => within(screen.getByTestId("column-col-a"));

describe("KanbanBoard", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(api.getBoard).mockResolvedValue(testBoard);
  });

  it("shows a loading message, then the saved board", async () => {
    render(<KanbanBoard onSignOut={() => {}} onSessionExpired={() => {}} />);
    expect(screen.getByRole("status")).toHaveTextContent(/loading/i);
    expect(await screen.findAllByTestId(/^column-/)).toHaveLength(5);
    expect(screen.getByText("No details yet.")).toBeInTheDocument();
  });

  it("can retry when loading fails", async () => {
    vi.mocked(api.getBoard).mockRejectedValueOnce(new api.ApiError(500));
    render(<KanbanBoard onSignOut={() => {}} onSessionExpired={() => {}} />);
    await userEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("First card")).toBeInTheDocument();
  });

  it("saves a column title once, on Enter", async () => {
    vi.mocked(api.renameColumn).mockResolvedValue({
      ...testBoard,
      columns: testBoard.columns.map((column) =>
        column.id === "col-a" ? { ...column, title: "Ideas" } : column
      ),
    });
    await renderBoard();
    const input = screen.getByLabelText("Backlog column title");
    await userEvent.clear(input);
    await userEvent.type(input, "Ideas{Enter}");
    expect(await screen.findByLabelText("Ideas column title")).toHaveValue("Ideas");
    expect(vi.mocked(api.renameColumn).mock.calls).toEqual([["col-a", "Ideas"]]);
  });

  it("restores a blank column title without saving", async () => {
    await renderBoard();
    const input = screen.getByLabelText("Backlog column title");
    await userEvent.clear(input);
    await userEvent.tab();
    expect(input).toHaveValue("Backlog");
    expect(api.renameColumn).not.toHaveBeenCalled();
  });

  it("restores a column title that could not be saved", async () => {
    vi.mocked(api.renameColumn).mockRejectedValue(new api.ApiError(500));
    await renderBoard();
    const input = screen.getByLabelText("Backlog column title");
    await userEvent.type(input, " 2{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not save/i);
    await waitFor(() => expect(input).toHaveValue("Backlog"));
  });

  it("adds a card", async () => {
    vi.mocked(api.createCard).mockResolvedValue({
      columns: testBoard.columns.map((column) =>
        column.id === "col-a"
          ? { ...column, cardIds: [...column.cardIds, "card-3"] }
          : column
      ),
      cards: {
        ...testBoard.cards,
        "card-3": { id: "card-3", title: "New card", details: "Notes" },
      },
    });
    await renderBoard();
    await userEvent.click(backlog().getByRole("button", { name: "Add a card" }));
    await userEvent.type(backlog().getByLabelText("Card title"), "New card");
    await userEvent.type(backlog().getByLabelText("Details"), "Notes");
    await userEvent.click(backlog().getByRole("button", { name: "Add card" }));
    expect(await backlog().findByText("New card")).toBeInTheDocument();
    expect(api.createCard).toHaveBeenCalledWith("col-a", "New card", "Notes");
    expect(backlog().queryByLabelText("Card title")).not.toBeInTheDocument();
  });

  it("edits a card", async () => {
    vi.mocked(api.updateCard).mockResolvedValue(withFirstCard("Edited"));
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Edit First card" }));
    const input = screen.getByLabelText("Card title");
    expect(input).toHaveValue("First card");
    await userEvent.clear(input);
    await userEvent.type(input, "Edited");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Edited")).toBeInTheDocument();
    expect(api.updateCard).toHaveBeenCalledWith("card-1", "Edited", "Some details");
  });

  it("keeps the edit form open when saving fails", async () => {
    vi.mocked(api.updateCard).mockRejectedValue(new api.ApiError(500));
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Edit First card" }));
    await userEvent.type(screen.getByLabelText("Card title"), " v2");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not save/i);
    expect(screen.getByLabelText("Card title")).toHaveValue("First card v2");
    await waitFor(() => expect(screen.getByRole("button", { name: "Save" })).toBeEnabled());
  });

  it("deletes a card", async () => {
    vi.mocked(api.deleteCard).mockResolvedValue({
      columns: testBoard.columns.map((column) =>
        column.id === "col-a" ? { ...column, cardIds: ["card-2"] } : column
      ),
      cards: { "card-2": testBoard.cards["card-2"] },
    });
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Delete First card" }));
    await waitFor(() => expect(screen.queryByText("First card")).not.toBeInTheDocument());
    expect(api.deleteCard).toHaveBeenCalledWith("card-1");
  });

  it("reports an expired session", async () => {
    vi.mocked(api.deleteCard).mockRejectedValue(new api.ApiError(401));
    const { onSessionExpired } = await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Delete First card" }));
    await waitFor(() => expect(onSessionExpired).toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("sends changes one at a time and in order", async () => {
    let finishFirst: (board: BoardData) => void = () => {};
    vi.mocked(api.deleteCard)
      .mockReturnValueOnce(new Promise((resolve) => (finishFirst = resolve)))
      .mockResolvedValueOnce({ ...testBoard, cards: {}, columns: testBoard.columns.map((column) => ({ ...column, cardIds: [] })) });
    await renderBoard();
    await userEvent.click(screen.getByRole("button", { name: "Delete First card" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete Second card" }));
    expect(api.deleteCard).toHaveBeenCalledTimes(1);

    finishFirst(testBoard);

    await waitFor(() => expect(screen.queryByText("Second card")).not.toBeInTheDocument());
    expect(vi.mocked(api.deleteCard).mock.calls).toEqual([["card-1"], ["card-2"]]);
  });
});
