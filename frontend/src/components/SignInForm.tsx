import { useState, type FormEvent } from "react";
import { signIn } from "@/lib/auth";

type SignInFormProps = {
  onSignedIn: () => void;
};

const inputClassName =
  "mt-2 w-full rounded-xl border border-[var(--stroke)] bg-white px-3 py-2 text-sm font-medium outline-none transition focus:border-[var(--primary-blue)]";

export const SignInForm = ({ onSignedIn }: SignInFormProps) => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      if (await signIn(username, password)) {
        onSignedIn();
        return;
      }
      setError("Incorrect username or password.");
    } catch {
      setError("Could not reach the server. Please try again.");
    }
    setIsSubmitting(false);
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-6">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-[32px] border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]"
      >
        <div className="h-2 w-10 rounded-full bg-[var(--accent-yellow)]" />
        <h1 className="mt-4 font-display text-3xl font-semibold">Kanban Studio</h1>
        <p className="mt-2 text-sm text-[var(--gray-text)]">
          Sign in to open your board.
        </p>
        <label className="mt-6 block text-sm font-semibold">
          Username
          <input
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
            required
            className={inputClassName}
          />
        </label>
        <label className="mt-4 block text-sm font-semibold">
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
            className={inputClassName}
          />
        </label>
        {error && (
          <p role="alert" className="mt-4 text-sm font-semibold">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-6 w-full rounded-full bg-[var(--secondary-purple)] px-4 py-3 text-xs font-semibold uppercase tracking-wide text-white transition hover:brightness-110 disabled:opacity-60"
        >
          Sign in
        </button>
      </form>
    </main>
  );
};
