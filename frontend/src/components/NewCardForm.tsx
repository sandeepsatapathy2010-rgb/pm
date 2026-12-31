import { useState } from "react";
import { CardForm } from "@/components/CardForm";

type NewCardFormProps = {
  onAdd: (title: string, details: string) => Promise<boolean>;
};

export const NewCardForm = ({ onAdd }: NewCardFormProps) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="mt-4">
      {isOpen ? (
        <CardForm
          submitLabel="Add card"
          onSubmit={async (title, details) => {
            const saved = await onAdd(title, details);
            if (saved) {
              setIsOpen(false);
            }
            return saved;
          }}
          onCancel={() => setIsOpen(false)}
        />
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          className="w-full rounded-full border border-dashed border-[var(--stroke)] px-3 py-2 text-xs font-semibold uppercase tracking-wide text-[var(--primary-blue)] transition hover:border-[var(--primary-blue)]"
        >
          Add a card
        </button>
      )}
    </div>
  );
};
