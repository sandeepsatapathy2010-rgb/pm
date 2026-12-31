"use client";

import { useCallback, useEffect, useState } from "react";
import { KanbanBoard } from "@/components/KanbanBoard";
import { SignInForm } from "@/components/SignInForm";
import { isSignedIn, signOut } from "@/lib/auth";

export const AuthGate = () => {
  const [status, setStatus] = useState<"loading" | "signed-out" | "signed-in">(
    "loading"
  );
  const [signOutFailed, setSignOutFailed] = useState(false);

  useEffect(() => {
    isSignedIn()
      .catch(() => false)
      .then((signedIn) => setStatus(signedIn ? "signed-in" : "signed-out"));
  }, []);

  const handleSessionExpired = useCallback(() => setStatus("signed-out"), []);

  const handleSignOut = async () => {
    try {
      await signOut();
      setSignOutFailed(false);
      setStatus("signed-out");
    } catch {
      setSignOutFailed(true);
    }
  };

  if (status === "loading") {
    return null;
  }

  if (status === "signed-out") {
    return <SignInForm onSignedIn={() => setStatus("signed-in")} />;
  }

  return (
    <>
      {signOutFailed && (
        <p role="alert" className="p-3 text-center text-sm font-semibold">
          Could not sign out. Please try again.
        </p>
      )}
      <KanbanBoard
        onSignOut={handleSignOut}
        onSessionExpired={handleSessionExpired}
      />
    </>
  );
};
