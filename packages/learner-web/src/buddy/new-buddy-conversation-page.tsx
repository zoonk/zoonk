import { Suspense } from "react";
import { handOverBuddyPage } from "./buddy-first-page";
import { BuddyPage } from "./buddy-pages";

async function NewConversation() {
  await handOverBuddyPage(() => Promise.resolve({}));
  return <BuddyPage />;
}

export function NewBuddyConversationPage() {
  return (
    <Suspense fallback={null}>
      <NewConversation />
    </Suspense>
  );
}
