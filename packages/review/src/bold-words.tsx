import { toBoldParts } from "@zoonk/utils/bold-parts";

/** A lesson's words with their bold as bold. */
export function BoldWords({ text }: { text: string }) {
  return toBoldParts(text).map((part, index) =>
    // oxlint-disable-next-line react/no-array-index-key -- a text's parts never reorder
    part.isBold ? <strong key={index}>{part.text}</strong> : part.text,
  );
}
