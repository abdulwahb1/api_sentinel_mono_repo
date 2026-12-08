import { createClient } from "@/lib/supabase/server";
import { ForEveryonePage } from "@/components/landing/for-everyone-page";

export const metadata = {
  title: "For everyone · API Sentinel",
  description:
    "A plain-language walkthrough of API Sentinel for non-technical users — the FYP-I accessibility highlight.",
};

export default async function ForEveryoneRoute() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <ForEveryonePage signedIn={Boolean(user)} />;
}
