import { supabase } from "./supabase";

// ---------------------------------------------------------------------------
// Google sign-in — redirects to Google, then back to the app.
// ---------------------------------------------------------------------------
export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${window.location.origin}/`,
    },
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Sign out — clears both Supabase session and local profile cache.
// ---------------------------------------------------------------------------
export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
}
