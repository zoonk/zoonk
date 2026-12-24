import { PAPER_COLORS } from "@/lib/metadata/paper-palette";
import { getQrCode } from "@zoonk/ui/lib/qr-runs";
import { type ShapedText } from "./shaped-text";

/** A name or title drawn by Pango, placed on its first baseline as CSS would place the text. */
export function ShapedImage({ above, text }: { above: number; text: ShapedText }) {
  return (
    <div
      style={{
        display: "flex",
        height: text.blockHeight,
        marginTop: above,
        position: "relative",
        width: "100%",
      }}
    >
      {/* oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image. */}
      <img
        alt=""
        height={text.height}
        src={text.src}
        style={{ left: 0, position: "absolute", top: text.top }}
        width={text.width}
      />
    </div>
  );
}

/*
 * Each picture inside Satori's drawing (an <img> or an inline <svg>) costs librsvg one compositing
 * pass over the whole canvas, about 0.1 s each on the print sheet, so marks are drawn with boxes.
 */

/** The check's legs, stroke and place as shares of its box, matched to the design's 16-unit glyph. */
const CHECK = { left: 0.36, long: 0.6, short: 0.3, stroke: 0.12, top: 0.12 };

export function CheckMark({ size }: { size: number }) {
  const stroke = `${size * CHECK.stroke}px solid ${PAPER_COLORS.success}`;

  return (
    <div
      style={{ display: "flex", flexShrink: 0, height: size, position: "relative", width: size }}
    >
      <div
        style={{
          borderBottom: stroke,
          borderRight: stroke,
          height: size * CHECK.long,
          left: size * CHECK.left,
          position: "absolute",
          top: size * CHECK.top,
          transform: "rotate(40deg)",
          width: size * CHECK.short,
        }}
      />
    </div>
  );
}

/** The certificate's paper is its quiet zone. Module edges land on whole pixels, so no hairline seams show between rows. */
export function QrCode({ size, url }: { size: number; url: string }) {
  const { modules, runs } = getQrCode(url);
  const edge = (index: number) => Math.round((index * size) / modules);

  return (
    <div
      style={{ display: "flex", flexShrink: 0, height: size, position: "relative", width: size }}
    >
      {runs.map((run) => (
        <div
          key={`${run.y}-${run.start}`}
          style={{
            background: PAPER_COLORS.ink,
            height: edge(run.y + 1) - edge(run.y),
            left: edge(run.start),
            position: "absolute",
            top: edge(run.y),
            width: edge(run.start + run.length) - edge(run.start),
          }}
        />
      ))}
    </div>
  );
}
