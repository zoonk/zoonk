import { useExtracted } from "next-intl";

/** The sentence a course starts from, and the empty box's example of its end. */
export function useNeedWords(): { example: string; label: string } {
  const t = useExtracted();

  return {
    example: t({
      description:
        "The empty box's example on a company's New course page, after “Our team needs”.",
      message: "to handle refunds after 30 days the new way…",
    }),
    label: t({
      description:
        "Starts the sentence somebody finishes with what their team has to learn: “Our team needs to handle refunds”, “Our team needs better Excel”.",
      message: "Our team needs",
    }),
  };
}
