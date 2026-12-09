import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND_NAME } from "@/lib/brand";
import { FONT_WEIGHTS } from "@/lib/certificates/certificate-spec";

/** Read while the module loads, as `shareCardFonts` are. */
const ICON = await readFile(join(process.cwd(), "src/app/icon.svg"));

export const OPEN_GRAPH_LOGO = `data:image/svg+xml;base64,${ICON.toString("base64")}`;

const NAME_SCALE = 0.8;
const GAP_SCALE = 0.3;

/** The logo and the name, as every share card and certificate draws them. */
export function Brand({
  logoSrc,
  scale,
  spec,
}: {
  logoSrc: string;
  scale: number;
  spec: { gap: number; logo: number; size: number };
}) {
  return (
    <div style={{ alignItems: "center", display: "flex", gap: spec.gap * scale }}>
      {/* oxlint-disable-next-line next/no-img-element -- ImageResponse renders plain img elements, not next/image. */}
      <img alt="" height={spec.logo * scale} src={logoSrc} width={spec.logo * scale} />
      <span
        style={{
          fontSize: spec.size * scale,
          fontWeight: FONT_WEIGHTS.brand,
          letterSpacing: "-0.03em",
        }}
      >
        {BRAND_NAME}
      </span>
    </div>
  );
}

/** The brand line that opens every share card. */
export function OpenGraphBrand({ size }: { size: number }) {
  return (
    <Brand
      logoSrc={OPEN_GRAPH_LOGO}
      scale={1}
      spec={{ gap: size * GAP_SCALE, logo: size, size: size * NAME_SCALE }}
    />
  );
}
