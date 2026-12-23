import { getCompanySite, readSitePage, toCompany } from "@/lib/site";
import { ImageResponse } from "next/og";

const SIZE = { height: 630, width: 1200 };
const INK = "#111113";
const MUTED = "#6b6b70";

/** The company's mark, its question and its address: what a shared link shows of its page. */
export async function GET() {
  const site = await getCompanySite();

  if (!site.claimed) {
    return new Response(null, { status: 404 });
  }

  const { page } = await readSitePage(site);
  const { color, logo, name } = toCompany(site);

  return new ImageResponse(
    <div
      style={{
        background: "#ffffff",
        color: INK,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: 80,
        width: "100%",
      }}
    >
      <div style={{ alignItems: "center", display: "flex", gap: 24 }}>
        {logo ? (
          // oxlint-disable-next-line next/no-img-element -- `next/og` draws plain images only.
          <img alt="" height={72} src={logo} style={{ borderRadius: 16 }} width={72} />
        ) : (
          <div style={{ background: color ?? INK, borderRadius: 16, height: 72, width: 72 }} />
        )}
        <div style={{ fontSize: 40 }}>{name}</div>
      </div>
      <div style={{ display: "flex", fontSize: 84, letterSpacing: -3, lineHeight: 1.1 }}>
        {page?.question ?? name}
      </div>
      <div style={{ color: MUTED, display: "flex", fontSize: 32 }}>{site.canonicalHost}</div>
    </div>,
    SIZE,
  );
}
