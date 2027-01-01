import { toBoldParts } from "@zoonk/utils/bold-parts";

/** A lesson's words with their bold as bold. */
export function BoldWords({ text }: { text: string }) {
  return toBoldParts(text).map((part, index) =>
    part.isBold ? (
      // oxlint-disable-next-line react/no-array-index-key -- a text's parts never reorder
      <strong className="font-semibold" key={index}>
        {part.text}
      </strong>
    ) : (
      part.text
    ),
  );
}
