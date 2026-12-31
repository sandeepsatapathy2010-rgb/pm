import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { ApiError, isSessionExpired, sendChat, type ChatMessage } from "@/lib/api";

type ChatSidebarProps = {
  isOpen: boolean;
  onClose: () => void;
  onBoardChanged: () => void;
  onSessionExpired: () => void;
};

// Stays mounted while closed, so the conversation and any pending answer are kept.
export const ChatSidebar = ({
  isOpen,
  onClose,
  onBoardChanged,
  onSessionExpired,
}: ChatSidebarProps) => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      input.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (log.current) {
      log.current.scrollTop = log.current.scrollHeight;
    }
  }, [messages, isSending, error, isOpen]);

  const send = async () => {
    const message = draft.trim();
    if (!message || isSending) {
      return;
    }
    const history = messages;
    setMessages([...history, { role: "user", content: message }]);
    setDraft("");
    setError("");
    setIsSending(true);

    try {
      const { reply } = await sendChat(message, history);
      setMessages([
        ...history,
        { role: "user", content: message },
        { role: "assistant", content: reply },
      ]);
    } catch (problem) {
      if (isSessionExpired(problem)) {
        onSessionExpired();
        return;
      }
      // Hand the message back so it can be sent again.
      setMessages(history);
      setDraft((current) => current || message);
      setError(
        problem instanceof ApiError ? problem.message : "Could not reach the server."
      );
    }
    setIsSending(false);
    // Also after a failure: the change may have been made before the reply was lost.
    onBoardChanged();
  };

  return (
    <aside
      id="chat"
      aria-label="AI chat"
      hidden={!isOpen}
      className="fixed inset-y-0 right-0 z-20 flex w-full flex-col border-l border-[var(--stroke)] bg-white shadow-[var(--shadow)] sm:w-[360px]"
    >
      <header className="flex items-start justify-between border-b border-[var(--stroke)] p-5">
        <div>
          <div className="h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
          <h2 className="mt-3 font-display text-lg font-semibold">Ask AI</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close chat"
          className="rounded-full border border-[var(--stroke)] px-3 py-2 text-xs font-semibold uppercase tracking-wide transition hover:border-[var(--primary-blue)]"
        >
          Close
        </button>
      </header>

      <div ref={log} role="log" className="flex flex-1 flex-col gap-3 overflow-y-auto p-5">
        {messages.length === 0 && (
          <p className="text-sm leading-6 text-[var(--gray-text)]">
            Ask about your board or say what to change, such as &quot;Add a card to
            Backlog called Book venue&quot;. Changes are made right away. Your board is
            sent to the AI provider with each message.
          </p>
        )}
        {messages.map((message, index) => (
          <p
            key={index}
            className={clsx(
              "max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-6",
              message.role === "user"
                ? "self-end bg-[var(--navy-dark)] text-white"
                : "self-start bg-[var(--surface)]"
            )}
          >
            <span className="sr-only">
              {message.role === "user" ? "You: " : "AI: "}
            </span>
            {message.content}
          </p>
        ))}
        {isSending && (
          <p role="status" className="text-sm text-[var(--gray-text)]">
            Thinking...
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm font-semibold">
            {error}
          </p>
        )}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
        className="border-t border-[var(--stroke)] p-5"
      >
        <textarea
          ref={input}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            // Enter also confirms text in some languages' keyboards.
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              void send();
            }
          }}
          aria-label="Message"
          placeholder="Type a message"
          maxLength={4000}
          rows={3}
          className="w-full resize-none rounded-xl border border-[var(--stroke)] px-3 py-2 text-sm outline-none transition focus:border-[var(--primary-blue)]"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          className="mt-3 w-full rounded-full bg-[var(--secondary-purple)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-60"
        >
          Send
        </button>
      </form>
    </aside>
  );
};
