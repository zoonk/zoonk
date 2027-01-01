import { PickChildPage } from "@/components/family/pick-child";
import { AWAY_PATH, getAwayPath } from "@/lib/family-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Asks a parent which of their children won't come to school or comes later.",
    message: "Who’s away or late?",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function WhoIsAwayPage() {
  const [t, title] = await Promise.all([getExtracted(), getTitle()]);

  return (
    <PickChildPage
      back={{ href: "/today", label: t("Today") }}
      isOffered={({ nextClassDay }) => nextClassDay !== null}
      path={AWAY_PATH}
      title={title}
      toPath={getAwayPath}
    />
  );
}
