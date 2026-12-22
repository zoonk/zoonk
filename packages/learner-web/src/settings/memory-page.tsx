import { getCurrentUserMemory } from "@zoonk/core/memory/get-current-user-memory";
import { Page } from "@zoonk/learn/_components/page";
import { MemorySwitchRow } from "@zoonk/learn/memory/memory-screen";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { SectionPageHeader } from "../components/learn/section-page";
import { MemorySettings } from "./memory-settings";
import { ProtectedSection } from "./protected-section";

export async function getMemoryMetadata(): Promise<Metadata> {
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

export async function MemoryPage() {
  const t = await getExtracted();

  return (
    <Page measure="column">
      <SectionPageHeader title={t("Memory")} />

      {/* Only the switch's row stands in: what is remembered decides how many rows follow. */}
      <Suspense fallback={<MemorySwitchRow />}>
        <MemoryContent />
      </Suspense>
    </Page>
  );
}
