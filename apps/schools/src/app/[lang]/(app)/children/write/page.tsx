import { PickChildPage } from "@/components/family/pick-child";
import { WRITE_PATH, getWritePath } from "@/lib/family-paths";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Asks a parent which of their children they write to the school about.",
    message: "Who is it about?",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

export default async function WhoToWriteAboutPage() {
  const [t, title] = await Promise.all([getExtracted(), getTitle()]);

  return (
    <PickChildPage
      back={{ href: "/messages", label: t("Messages") }}
      path={WRITE_PATH}
      title={title}
      toPath={getWritePath}
    />
  );
}
