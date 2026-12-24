import { getAcademyName } from "@/lib/academy-name";
import { toCompany } from "@/lib/site";
import { getAcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";

const SIZE = { height: 630, width: 1200 };
const INK = "#111113";
const MUTED = "#6b6b70";

/** What a shared link shows: the company's mark, its academy or one of its courses, and its address. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[host]/[lang]/share-card">,
) {
  const site = await getRequestSite();

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const { lang } = await params;
  const language = getSupportedLocaleFromLanguage(lang);
  const { organizationId } = site;
  const slug = request.nextUrl.searchParams.get("course");

  const [academy, course] = await Promise.all([
    getAcademyName({ company: site.name, locale: language }),
    slug ? getAcademyCourse({ language, organizationId, slug }) : null,
  ]);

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
        <div style={{ fontSize: 40 }}>{course ? academy : name}</div>
      </div>
      <div style={{ display: "flex", fontSize: 84, letterSpacing: -3, lineHeight: 1.1 }}>
        {course?.title ?? academy}
      </div>
      <div style={{ color: MUTED, display: "flex", fontSize: 32 }}>{site.canonicalHost}</div>
    </div>,
    SIZE,
  );
}
