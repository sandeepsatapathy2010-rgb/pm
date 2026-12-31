import type { BoardData } from "@/lib/kanban";

export const testBoard: BoardData = {
  columns: [
    { id: "col-a", title: "Backlog", cardIds: ["card-1", "card-2"] },
    { id: "col-b", title: "Discovery", cardIds: [] },
    { id: "col-c", title: "In Progress", cardIds: [] },
    { id: "col-d", title: "Review", cardIds: [] },
    { id: "col-e", title: "Done", cardIds: [] },
  ],
  cards: {
    "card-1": { id: "card-1", title: "First card", details: "Some details" },
    "card-2": { id: "card-2", title: "Second card", details: "" },
  },
};
