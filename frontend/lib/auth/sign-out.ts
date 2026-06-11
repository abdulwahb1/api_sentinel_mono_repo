import { createClient } from "@/lib/supabase/client";

export async function signOutAndRedirect() {
  const supabase = createClient();
  await supabase.auth.signOut();
  window.location.href = "/login";
}
