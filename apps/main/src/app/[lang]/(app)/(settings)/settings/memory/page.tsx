import { SectionPageHeader } from "@/components/learn/section-page";
import { getCurrentUserMemory } from "@zoonk/core/memory/get-current-user-memory";
import { Page } from "@zoonk/learn/_components/page";
import { MemorySwitchRow } from "@zoonk/learn/memory/memory-screen";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { ProtectedSection } from "../../_components/protected-section";
import { MemorySettings } from "./memory-settings";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("See, correct or delete what Zoonk remembers about you."),
    robots: { follow: false, index: false },
    title: t("Memory"),
  };
}

async function MemoryContent() {
  const memory = await getCurrentUserMemory();

  return (
    <ProtectedSection allowGuests next="/settings/memory">
      {memory && <MemorySettings memory={memory} />}
    </ProtectedSection>
  );
}

export default async function MemoryPage() {
  const t = await getExtracted();

  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/settings/memory/page.tsx" />
      <Page measure="column">
        <SectionPageHeader title={t("Memory")} />

        {/* Only the switch's row stands in: what is remembered decides how many rows follow. */}
        <Suspense fallback={<MemorySwitchRow />}>
          <MemoryContent />
        </Suspense>
      </Page>
    </>
  );
}
