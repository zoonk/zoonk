import { SiteAnswers } from "@zoonk/ui/components/site-questions";
import { getExtracted } from "next-intl/server";
import { type ComponentProps } from "react";

export async function Questions({ items }: Pick<ComponentProps<typeof SiteAnswers>, "items">) {
  const t = await getExtracted();

  return (
    <SiteAnswers
      items={items}
      title={t({
        description: "[faq-heading] The heading over a public page's frequently asked questions.",
        id: "publicQuestionsTitle",
        message: "Questions",
      })}
    />
  );
}
