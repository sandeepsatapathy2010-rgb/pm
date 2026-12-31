"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  closestCorners,
  pointerWithin,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { KanbanColumn } from "@/components/KanbanColumn";
import { KanbanCardPreview } from "@/components/KanbanCardPreview";
import { ChatSidebar } from "@/components/ChatSidebar";
import * as api from "@/lib/api";
import { moveCard, type BoardData } from "@/lib/kanban";

type KanbanBoardProps = {
  onSignOut: () => void;
  onSessionExpired: () => void;
};

export const KanbanBoard = ({ onSignOut, onSessionExpired }: KanbanBoardProps) => {
  const [board, setBoard] = useState<BoardData | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 6 },
    }),
    // The press delay lets a swipe scroll the page instead of dragging a card.
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 8 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const [isChatOpen, setIsChatOpen] = useState(false);
  const chatToggle = useRef<HTMLButtonElement>(null);
  // The last board the server returned, restored when a save fails.
  const savedBoard = useRef<BoardData | null>(null);
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());
  const pendingSaves = useRef(0);

  useEffect(() => {
    api.getBoard().then(
      (loaded) => {
        savedBoard.current = loaded;
        setBoard(loaded);
      },
      (error) => {
        if (api.isSessionExpired(error)) {
          onSessionExpired();
        } else {
          setLoadFailed(true);
        }
      }
    );
  }, [loadAttempt, onSessionExpired]);

  // Saves run one at a time, and the screen catches up with the server once the
  // last one finishes, so a slow response cannot undo a newer change.
  const save = async (request: () => Promise<BoardData>) => {
    setSaveFailed(false);
    pendingSaves.current += 1;

    const attempt = saveQueue.current.then(async () => {
      try {
        savedBoard.current = await request();
        return true;
      } catch (error) {
        if (api.isSessionExpired(error)) {
          onSessionExpired();
          return false;
        }
        setSaveFailed(true);
        savedBoard.current = await api.getBoard().catch(() => savedBoard.current);
        return false;
      }
    });
    saveQueue.current = attempt;

    const saved = await attempt;
    pendingSaves.current -= 1;
    if (pendingSaves.current === 0) {
      setBoard(savedBoard.current);
    }
    return saved;
  };

  if (!board) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6">
        {loadFailed ? (
          <>
            <p role="alert" className="text-sm font-semibold">
              Could not load your board.
            </p>
            <button
              type="button"
              onClick={() => {
                setLoadFailed(false);
                setLoadAttempt((attempt) => attempt + 1);
              }}
              className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
            >
              Try again
            </button>
          </>
        ) : (
          <p role="status" className="text-sm text-[var(--gray-text)]">
            Loading your board...
          </p>
        )}
      </main>
    );
  }

  // Mouse and touch drags only target the column under the pointer, so dropping
  // outside every column cancels. Keyboard drags have no pointer.
  const collisionDetection: CollisionDetection = (args) => {
    if (!args.pointerCoordinates) {
      return closestCorners(args);
    }
    // Columns can sit behind the chat, and dropping there should not reach them.
    const { x, y } = args.pointerCoordinates;
    if (document.elementsFromPoint(x, y).some(({ id }) => id === "chat")) {
      return [];
    }
    const hitIds = pointerWithin(args).map((collision) => collision.id);
    const column = board.columns.find(({ id }) => hitIds.includes(id));
    if (!column) {
      return [];
    }
    const targetIds = column.cardIds.length > 0 ? column.cardIds : [column.id];
    return closestCorners({
      ...args,
      droppableContainers: args.droppableContainers.filter(({ id }) =>
        targetIds.includes(id as string)
      ),
    });
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveCardId(event.active.id as string);
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    setActiveCardId(null);

    if (!over || active.id === over.id) {
      return;
    }

    const activeRect = active.rect.current.translated;
    const insertAfter =
      !(event.activatorEvent instanceof KeyboardEvent) &&
      activeRect !== null &&
      activeRect.top + activeRect.height / 2 >
        over.rect.top + over.rect.height / 2;

    const cardId = active.id as string;
    const columns = moveCard(board.columns, cardId, over.id as string, insertAfter);
    const target = columns.find((column) => column.cardIds.includes(cardId));
    if (columns === board.columns || !target) {
      return;
    }

    // Show the move right away; dragging would feel broken if it waited.
    setBoard({ ...board, columns });
    void save(() => api.moveCard(cardId, target.id, target.cardIds.indexOf(cardId)));
  };

  const titleOf = (id: UniqueIdentifier) =>
    board.cards[id]?.title ??
    board.columns.find((column) => column.id === id)?.title;

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${titleOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} is over ${titleOf(over.id)}.`
        : `${titleOf(active.id)} is not over a column.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${titleOf(active.id)} was dropped on ${titleOf(over.id)}.`
        : `${titleOf(active.id)} was returned to its place.`,
    onDragCancel: ({ active }) => `Moving ${titleOf(active.id)} was cancelled.`,
  };

  const activeCard = activeCardId ? board.cards[activeCardId] : null;

  return (
    <div className={clsx("relative overflow-hidden", isChatOpen && "lg:pr-[360px]")}>
      <div className="pointer-events-none absolute left-0 top-0 h-[420px] w-[420px] -translate-x-1/3 -translate-y-1/3 rounded-full bg-[radial-gradient(circle,_rgba(32,157,215,0.25)_0%,_rgba(32,157,215,0.05)_55%,_transparent_70%)]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[520px] w-[520px] translate-x-1/4 translate-y-1/4 rounded-full bg-[radial-gradient(circle,_rgba(117,57,145,0.18)_0%,_rgba(117,57,145,0.05)_55%,_transparent_75%)]" />

      <main className="relative mx-auto flex min-h-screen max-w-[1500px] flex-col gap-10 px-6 pb-16 pt-12">
        <header className="flex flex-col gap-6 rounded-[32px] border border-[var(--stroke)] bg-white/80 p-8 shadow-[var(--shadow)] backdrop-blur">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
                Single Board Kanban
              </p>
              <h1 className="mt-3 font-display text-4xl font-semibold text-[var(--navy-dark)]">
                Kanban Studio
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--gray-text)]">
                Keep momentum visible. Rename columns, drag cards between stages,
                and capture quick notes without getting buried in settings.
              </p>
            </div>
            <div className="flex flex-col items-end gap-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  ref={chatToggle}
                  onClick={() => setIsChatOpen(!isChatOpen)}
                  aria-expanded={isChatOpen}
                  aria-controls="chat"
                  className="rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110"
                >
                  Ask AI
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)]"
                >
                  Sign out
                </button>
              </div>
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] px-5 py-4">
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[var(--gray-text)]">
                  Focus
                </p>
                <p className="mt-2 text-lg font-semibold text-[var(--primary-blue)]">
                  One board. Five columns. Zero clutter.
                </p>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {board.columns.map((column) => (
              <div
                key={column.id}
                className="flex items-center gap-2 rounded-full border border-[var(--stroke)] px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--navy-dark)]"
              >
                <span className="h-2 w-2 rounded-full bg-[var(--accent-yellow)]" />
                {column.title}
              </div>
            ))}
          </div>
        </header>

        <DndContext
          id="board"
          accessibility={{ announcements }}
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
        >
          <section
            className={clsx(
              "grid gap-6",
              isChatOpen
                ? "lg:grid-cols-[repeat(5,minmax(230px,1fr))] lg:overflow-x-auto lg:pb-12"
                : "lg:grid-cols-5"
            )}
          >
            {board.columns.map((column) => (
              <KanbanColumn
                key={column.id}
                column={column}
                cards={column.cardIds.map((cardId) => board.cards[cardId])}
                onRename={(columnId, title) =>
                  save(() => api.renameColumn(columnId, title))
                }
                onAddCard={(columnId, title, details) =>
                  save(() => api.createCard(columnId, title, details))
                }
                onUpdateCard={(cardId, title, details) =>
                  save(() => api.updateCard(cardId, title, details))
                }
                onDeleteCard={(cardId) => void save(() => api.deleteCard(cardId))}
              />
            ))}
          </section>
          <DragOverlay>
            {activeCard ? (
              <div className="w-[260px]">
                <KanbanCardPreview card={activeCard} />
              </div>
            ) : null}
          </DragOverlay>
        </DndContext>

        {saveFailed && (
          <p
            role="alert"
            className="fixed bottom-6 left-1/2 z-30 w-max max-w-[90vw] -translate-x-1/2 rounded-full bg-[var(--navy-dark)] px-6 py-3 text-sm font-semibold text-white shadow-[var(--shadow)]"
          >
            Could not save that change. Please try again.
          </p>
        )}
      </main>

      <ChatSidebar
        isOpen={isChatOpen}
        onClose={() => {
          setIsChatOpen(false);
          chatToggle.current?.focus();
        }}
        // Queued behind any saves in progress, so it cannot undo them.
        onBoardChanged={() => void save(api.getBoard)}
        onSessionExpired={onSessionExpired}
      />
    </div>
  );
};
