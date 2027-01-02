import encodeQR from "qr";

/** The smallest quiet zone `qr` allows; the card's own white space is the rest. */
const BORDER = 1;

/** The code is printed beside it in letters, so a screen reader skips the square. */
export function QrCode({ text }: { text: string }) {
  const rows = encodeQR(text, "raw", { border: BORDER, ecc: "medium" });

  const path = rows
    .flatMap((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");

  return (
    <svg aria-hidden="true" data-slot="qr-code" viewBox={`0 0 ${rows.length} ${rows.length}`}>
      <path d={path} />
    </svg>
  );
}
