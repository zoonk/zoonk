/** Bold shows as bold; its marks come back only while the line is being edited. */
export function RichLine({ text }: { text: string }) {
  // The group keeps what each pair of marks holds, so every other part is a bold one.
  return text.split(/\*\*(?<bold>\S(?:.*?\S)?)\*\*/u).map((part, index) =>
    index % 2 === 1 ? (
      // oxlint-disable-next-line react/no-array-index-key -- a line's parts never reorder
      <strong key={index}>{part}</strong>
    ) : (
      part
    ),
  );
}
