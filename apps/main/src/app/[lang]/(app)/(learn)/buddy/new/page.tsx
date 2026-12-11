import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { Suspense } from "react";
import { handOverBuddyPage } from "../buddy-first-page";
import { BuddyPage } from "../buddy-pages";

async function NewConversation() {
  await handOverBuddyPage(() => Promise.resolve({}));
  return <BuddyPage />;
}

export default function NewBuddyConversationPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/buddy/new/page.tsx" />
      <Suspense fallback={null}>
        <NewConversation />
      </Suspense>
    </>
  );
}
