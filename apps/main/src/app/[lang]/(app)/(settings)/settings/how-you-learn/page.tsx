import { getHowYouLearn } from "@zoonk/core/profile/sayings/get-how-you-learn";
import { Page } from "@zoonk/learn/_components/page";
import {
  type HowYouLearnActions,
  HowYouLearnScreen,
} from "@zoonk/learn/how-you-learn/how-you-learn-screen";
import { SectionPageHeader } from "@zoonk/learner-web/components/learn/section-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ProtectedSection } from "../../_components/protected-section";
import { addSayingAction, editSayingAction, removeSayingAction } from "./actions";

const ACTIONS: HowYouLearnActions = {
  addSaying: addSayingAction,
  editSaying: editSayingAction,
  removeSaying: removeSayingAction,
};

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    robots: { follow: false, index: false },
    title: t({
      description: "A page inside Settings with the learner's own sentences about how they learn.",
      message: "How you learn",
    }),
  };
}

async function HowYouLearnContent() {
  const view = await getHowYouLearn();

  return (
    <ProtectedSection allowGuests next="/settings/how-you-learn">
      {view && <HowYouLearnScreen actions={ACTIONS} view={view} />}
    </ProtectedSection>
  );
}

export default async function HowYouLearnPage() {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader
        title={t({
          description:
            "A page inside Settings with the learner's own sentences about how they learn.",
          message: "How you learn",
        })}
      />

      <Suspense fallback={null}>
        <HowYouLearnContent />
      </Suspense>
    </Page>
  );
}
