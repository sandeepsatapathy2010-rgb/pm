export const isSignedIn = async () => (await fetch("/api/me")).ok;

export const signIn = async (username: string, password: string) => {
  const response = await fetch("/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, password }),
  });
  if (!response.ok && response.status !== 401) {
    throw new Error(`Sign in failed with status ${response.status}`);
  }
  return response.ok;
};

export const signOut = async () => {
  const response = await fetch("/api/logout", { method: "POST" });
  if (!response.ok) {
    throw new Error(`Sign out failed with status ${response.status}`);
  }
};
