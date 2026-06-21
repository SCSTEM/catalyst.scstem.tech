import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  fetchOptions: { credentials: "include" },
});

export const { useSession, signIn, signOut } = authClient;

export function signInWithSlack(callbackURL = "/") {
  return authClient.signIn.social({ provider: "slack", callbackURL });
}
