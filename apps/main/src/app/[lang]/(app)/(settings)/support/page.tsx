import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { SupportContent } from "./support-content";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    description: t("Ask a question, report a problem or share an idea. We answer by email."),
    title: t({ description: "[support] The help area for contacting Zoonk.", message: "Help" }),
  };
}

export default async function Support() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/support/page.tsx" />
      <SupportContent />
    </>
  );
}
