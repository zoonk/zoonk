import { formatWithUnit } from "@zoonk/utils/math-answer";
import { type ActivityContentFor, type ActivityStepContent } from "../activity-templates";

type Item = ActivityContentFor<"categorize">["fields"]["items"][number];

function inWords({ amounts, facts = [], quote, text }: Item, language: string): string {
  const amount = (value: number) =>
    formatWithUnit({ locale: language, unit: amounts?.unit, value });

  return [
    text,
    quote && `“${quote.text}”`,
    ...facts.map(({ label, value }) => `${label}: ${value}`),
    ...(amounts ? [...amounts.bars, amounts.limit] : []).map(
      ({ label, value }) => `${label}: ${amount(value)}`,
    ),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Each case with what it's judged by written out, for the apps installed before cases drew it. */
export function withCasesInWords(content: ActivityStepContent, language: string) {
  return content.template === "categorize"
    ? {
        ...content,
        fields: {
          ...content.fields,
          items: content.fields.items.map((item) => ({ ...item, text: inWords(item, language) })),
        },
      }
    : content;
}
