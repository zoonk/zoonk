import { getQrCode } from "@zoonk/ui/lib/qr-runs";
import { cn } from "@zoonk/ui/lib/utils";

/**
 * An address another phone's camera opens. Dark on white in every theme, since a camera reads nothing else, with its
 * quiet zone around it. Draw it on the server: the encoder has nothing to do in a browser.
 */
export function QrCode({
  className,
  label,
  url,
}: {
  className?: string;
  label: string;
  url: string;
}) {
  const { modules, runs } = getQrCode(url);

  return (
    <span
      className={cn("inline-block rounded-2xl bg-white p-4 forced-color-adjust-none", className)}
      data-slot="qr-code"
    >
      <svg
        aria-label={label}
        className="block size-full"
        role="img"
        shapeRendering="crispEdges"
        viewBox={`0 0 ${modules} ${modules}`}
      >
        {runs.map(({ length, start, y }) => (
          <rect
            className="fill-black"
            height={1}
            key={`${y}-${start}`}
            width={length}
            x={start}
            y={y}
          />
        ))}
      </svg>
    </span>
  );
}
