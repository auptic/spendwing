// Opaque browser identifier for synthetic records only. This is not user authentication.
export const sessionKey =
  localStorage.getItem("orbit-key") || crypto.randomUUID();
localStorage.setItem("orbit-key", sessionKey);
