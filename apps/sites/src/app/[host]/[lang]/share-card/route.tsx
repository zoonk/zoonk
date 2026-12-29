import { getAcademyName } from "@/lib/academy-name";
import { toCompany } from "@/lib/site";
import { getAcademyCourse } from "@zoonk/core/brands/academy/get-academy";
import { getRequestSite } from "@zoonk/core/brands/sites/get-site";
import { fetchImage, getPngDataUrl } from "@zoonk/core/images/drawable-image";
import { satoriFonts } from "@zoonk/core/images/satori-fonts";
import { getOpenGraphTextSize } from "@zoonk/learner-web/lib/open-graph/text-size";
import {
  getOpenGraphText,
  getOpenGraphWordBreak,
} from "@zoonk/learner-web/lib/open-graph/word-break";
import { toInitials } from "@zoonk/ui/components/company-mark";
import { getCompanyInk } from "@zoonk/ui/lib/company-ink";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";

/** Vercel bundles routes by their limits, so one of its own keeps sharp and fonts out of every other route's function. */
export const maxDuration = 10;

const SIZE = { height: 630, width: 1200 };
const INK = "#111113";
const MUTED = "#6b6b70";

const PADDING = 80;
/** What the mark above and the address below leave, with room around it. */
const TITLE = { height: 312, largest: 84, lineHeight: 1.1, width: SIZE.width - PADDING * 2 };

const EDGE = "1px solid rgba(0, 0, 0, 0.1)";
const MARK = { borderRadius: 16, height: 72, width: 72 };

async function readLogo(url: string | null) {
  const image = url && (await fetchImage(url));
  return image ? getPngDataUrl({ image, maxEdge: MARK.width * 2 }) : null;
}

/** `CompanyMark`, as `next/og` can draw it. */
function Mark({ color, logo, name }: { color: string | null; logo: string | null; name: string }) {
  return logo ? (
    // oxlint-disable-next-line next/no-img-element -- `next/og` draws plain images only.
    <img alt="" height={72} src={logo} style={{ ...MARK, border: EDGE }} width={72} />
  ) : (
    <div
      style={{
        ...MARK,
        alignItems: "center",
        background: color ?? INK,
        color: color ? getCompanyInk(color) : "#ffffff",
        display: "flex",
        fontSize: 30,
        justifyContent: "center",
      }}
    >
      {toInitials(name, 2)}
    </div>
  );
}

/** What a shared link shows: the company's mark, its academy or one of its courses, and its address. */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/[host]/[lang]/share-card">,
) {
  const [site, { lang }] = await Promise.all([getRequestSite(), params]);

  if (!site?.claimed) {
    return new Response(null, { status: 404 });
  }

  const { color, logo, name } = toCompany(site);
  const language = getSupportedLocaleFromLanguage(lang);

  const { organizationId } = site;
  const slug = request.nextUrl.searchParams.get("course");

  const [academy, course, picture] = await Promise.all([
    getAcademyName({ company: name, locale: language }),
    slug ? getAcademyCourse({ language, organizationId, slug }) : null,
    readLogo(logo),
  ]);

  const title = course?.title ?? academy;

  return new ImageResponse(
    <div
      style={{
        background: "#ffffff",
        color: INK,
        display: "flex",
        flexDirection: "column",
        height: "100%",
        justifyContent: "space-between",
        padding: PADDING,
        width: "100%",
      }}
    >
      <div style={{ alignItems: "center", display: "flex", gap: 24 }}>
        <Mark color={color} logo={picture} name={name} />
        <div style={{ fontSize: 40 }}>{course ? academy : name}</div>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          fontSize: getOpenGraphTextSize({ ...TITLE, language, texts: [title] }),
          letterSpacing: "-0.036em",
          lineHeight: TITLE.lineHeight,
          wordBreak: getOpenGraphWordBreak(language),
        }}
      >
        {getOpenGraphText({ language, text: title })}
      </div>
      <div style={{ color: MUTED, display: "flex", fontSize: 32 }}>{site.canonicalHost}</div>
    </div>,
    { ...SIZE, fonts: satoriFonts },
  );
}
