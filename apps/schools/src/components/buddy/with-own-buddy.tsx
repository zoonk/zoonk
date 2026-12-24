import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { OwnBuddyProvider } from "./school-buddy";

/** Whoever is in now, so a shared computer shows each student theirs. */
export async function WithOwnBuddy({ children }: { children: React.ReactNode }) {
  const me = await getMyName();
  return <OwnBuddyProvider buddy={me?.buddy ?? null}>{children}</OwnBuddyProvider>;
}
