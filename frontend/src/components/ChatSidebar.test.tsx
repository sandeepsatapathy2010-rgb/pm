import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ChatSidebar } from "@/components/ChatSidebar";
import * as api from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof api>()),
  sendChat: vi.fn(),
}));

const setup = () => {
  const props = {
    onClose: vi.fn(),
    onBoardChanged: vi.fn(),
    onSessionExpired: vi.fn(),
  };
  const { rerender } = render(<ChatSidebar isOpen {...props} />);
  return {
    ...props,
    setOpen: (isOpen: boolean) => rerender(<ChatSidebar isOpen={isOpen} {...props} />),
  };
};

const input = () => screen.getByLabelText("Message");

describe("ChatSidebar", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("sends on Enter, shows the reply, and refreshes the board", async () => {
    let answer: (value: { reply: string }) => void = () => {};
    vi.mocked(api.sendChat).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { onBoardChanged } = setup();
    expect(input()).toHaveFocus();

    await userEvent.type(input(), "Add a card{Enter}");

    expect(screen.getByText("Add a card")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Thinking");
    expect(input()).toHaveValue("");
    expect(onBoardChanged).not.toHaveBeenCalled();

    answer({ reply: "Added it." });

    expect(await screen.findByText("Added it.")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(onBoardChanged).toHaveBeenCalledOnce();
  });

  it("sends the earlier conversation with each message", async () => {
    vi.mocked(api.sendChat).mockResolvedValue({ reply: "Answer" });
    setup();
    await userEvent.type(input(), "One{Enter}");
    await screen.findByText("Answer");
    await userEvent.type(input(), "Two{Enter}");
    expect(vi.mocked(api.sendChat).mock.calls).toEqual([
      ["One", []],
      ["Two", [{ role: "user", content: "One" }, { role: "assistant", content: "Answer" }]],
    ]);
  });

  it("starts a new line on Shift+Enter and ignores blank messages", async () => {
    setup();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
    await userEvent.type(input(), "  {Enter}");
    await userEvent.clear(input());
    await userEvent.type(input(), "a{Shift>}{Enter}{/Shift}b");
    expect(input()).toHaveValue("a\nb");
    expect(api.sendChat).not.toHaveBeenCalled();
  });

  it("explains a failure and hands the message back", async () => {
    vi.mocked(api.sendChat).mockRejectedValue(new api.ApiError(502, "Nothing was changed."));
    const { onBoardChanged } = setup();
    await userEvent.type(input(), "Do it{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Nothing was changed.");
    expect(input()).toHaveValue("Do it");
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();
    expect(onBoardChanged).toHaveBeenCalledOnce();
  });

  it("reports an expired session", async () => {
    vi.mocked(api.sendChat).mockRejectedValue(new api.ApiError(401));
    const { onSessionExpired } = setup();
    await userEvent.type(input(), "Hi{Enter}");
    await waitFor(() => expect(onSessionExpired).toHaveBeenCalled());
  });

  it("keeps the conversation while closed", async () => {
    vi.mocked(api.sendChat).mockResolvedValue({ reply: "Answer" });
    const { setOpen, onClose } = setup();
    await userEvent.type(input(), "One{Enter}");
    await screen.findByText("Answer");
    await userEvent.click(screen.getByRole("button", { name: "Close chat" }));
    expect(onClose).toHaveBeenCalled();
    setOpen(false);
    expect(screen.getByText("Answer")).not.toBeVisible();
    setOpen(true);
    expect(screen.getByText("Answer")).toBeVisible();
    expect(input()).toHaveFocus();
  });
});
