import { useExtracted } from "next-intl";

/** What our AI does that a company pays for, by one name wherever it's switched, priced or billed. */
export function useKindNames() {
  const t = useExtracted();

  return {
    call: t({
      description: "Practicing a conversation out loud, as a phone call.",
      message: "Practice by phone",
    }),
    chat: t({ description: "Practicing a conversation in writing.", message: "Practice by chat" }),
    help: t("Help inside a lesson"),
    newLesson: t({
      description:
        "On a company's bill: the lessons, mind maps and study plans our AI wrote for it this month.",
      message: "New content",
    }),
  };
}
