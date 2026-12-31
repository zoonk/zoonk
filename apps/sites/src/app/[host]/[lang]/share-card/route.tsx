import { getSiteLook, toCompany } from "@/lib/site";
import { findCompanyCourse } from "@zoonk/core/brands/lessons/company-courses";
import { getRequestSite, getSitePage } from "@zoonk/core/brands/sites/get-site";
import { fetchImage, getPngDataUrl } from "@zoonk/core/images/drawable-image";
import { satoriFonts } from "@zoonk/core/images/satori-fonts";
import { getOpenGraphTextSize } from "@zoonk/learner-web/lib/open-graph/text-size";
import {
  getOpenGraphText,
  getOpenGraphWordBreak,
} from "@zoonk/learner-web/lib/open-graph/word-break";
import { toInitials } from "@zoonk/ui/components/company-mark";
import { getCompanyInk } from "@zoonk/ui/lib/company-ink";
import { getLookInks } from "@zoonk/ui/lib/company-look";
import {
  SHARE_CARD_INKS,
  SHARE_CARD_PADDING,
  SHARE_CARD_SIZE,
  ShareCard,
} from "@zoonk/ui/patterns/share-card/share-card";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { ImageResponse } from "next/og";
import { type NextRequest } from "next/server";

/** Vercel bundles routes by their limits, so one of its own keeps sharp and fonts out of every other route's function. */
export const maxDuration = 10;

/** What the mark above and the address below leave, with room around it. */
const TITLE = {
  height: 312,
  largest: 84,
  lineHeight: 1.1,
  width: SHARE_CARD_SIZE.width - SHARE_CARD_PADDING * 2,
};

const EDGE = "1px solid rgba(0, 0, 0, 0.1)";
const MARK = { borderRadius: 16, height: 72, width: 72 };

async function readLogo(url: string | null) {
  const image = url && (await fetchImage(url));
  return image ? getPngDataUrl({ image, maxEdge: MARK.width * 2 }) : null;
}

/** `CompanyMark`, as `next/og` can draw it. */
function Mark({
  color,
  inks: { ink, page },
  logo,
  name,
}: {
  color: string | null;
  inks: typeof SHARE_CARD_INKS;
  logo: string | null;
  name: string;
}) {
  return logo ? (
    // oxlint-disable-next-line next/no-img-element -- `next/og` draws plain images only.
    <img alt="" height={72} src={logo} style={{ ...MARK, border: EDGE }} width={72} />
  ) : (
    <div
      style={{
        ...MARK,
        alignItems: "center",
        background: color ?? ink,
        color: color ? getCompanyInk(color) : page,
        display: "flex",
        fontSize: 30,
        justifyContent: "center",
      }}
    >
      {toInitials(name, 2)}
    </div>
  );
}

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
  const { searchParams } = request.nextUrl;
  const slug = searchParams.get("lesson") ?? searchParams.get("course");

  const [page, found, mark, look] = await Promise.all([
    getSitePage({ language, organizationId }),
    slug ? findCompanyCourse({ language, organizationId, slug }) : null,
    readLogo(logo),
    getSiteLook(site),
  ]);

  const inks = look ? getLookInks(look) : SHARE_CARD_INKS;

  const lesson = found?.course.lessons[Number(searchParams.get("place") ?? "1") - 1];
  const isPart = searchParams.has("lesson") && found && found.course.lessons.length > 1;
  const title = (isPart ? lesson?.title : found?.course.title) ?? page?.line ?? name;

  return new ImageResponse(
    <ShareCard
      address={site.canonicalHost}
      inks={inks}
      mark={<Mark color={color} inks={inks} logo={mark} name={name} />}
      name={name}
      titleStyle={{
        fontSize: getOpenGraphTextSize({ ...TITLE, language, texts: [title] }),
        lineHeight: TITLE.lineHeight,
        wordBreak: getOpenGraphWordBreak(language),
      }}
    >
      {getOpenGraphText({ language, text: title })}
    </ShareCard>,
    { ...SHARE_CARD_SIZE, fonts: satoriFonts },
  );
}
