import "server-only";
import { type BrandOpening, asc, db, getAddressWhere } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { companyNameTag, siteTag } from "../../cache/tags";
import { pickSiteLanguage } from "../problems/_utils/open-brand-site";
import { findBrandSubscription } from "../sites/subscription";
import { countLineLessons } from "./_utils/line-lessons";
import { OPENING_SECTIONS } from "./_utils/line-rows";
import { listItems } from "./_utils/list-items";
import { groupByJob, toPlaces } from "./_utils/opening-places";
import {
  type BrandOpeningPay,
  type BrandOpeningSection,
  type BrandOpeningSummary,
  type BrandOpeningView,
} from "./contract";

/** A company whose page anyone can open. A page nobody claimed is private, its jobs included. */
function findPublicCompany(brandSlug: string) {
  return db.query.organizations
    .findFirst({
      columns: { id: true },
      where: {
        ...getAddressWhere(brandSlug),
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true }, state: "ready" },
      },
      with: { brandSite: { columns: { languages: true, paysJobPrep: true } } },
    })
    .then((row) => row ?? null);
}

/** In the order its postings came, which a job's places keep. */
function listOpen(organizationId: string) {
  return db.query.brandOpenings.findMany({
    orderBy: { id: "asc" },
    where: { organizationId, status: "open" },
    with: {
      lines: {
        orderBy: { position: "asc" },
        where: { position: { isNotNull: true } },
        with: { words: true },
      },
      products: true,
    },
  });
}

/** The jobs a company takes applications for now, by title. Null when it has no public page. */
export async function listBrandOpenings(brandSlug: string): Promise<BrandOpeningSummary[] | null> {
  "use cache";
  cacheTag(companyNameTag(brandSlug));

  const company = await findPublicCompany(brandSlug);

  if (!company) {
    return null;
  }

  cacheTag(siteTag(company.id));

  const jobs = groupByJob(await listOpen(company.id)).toSorted(([one], [other]) =>
    (one?.title ?? "").localeCompare(other?.title ?? "", "en"),
  );

  return jobs.flatMap((openings) => {
    const [first] = openings;
    const places = toPlaces(openings);

    return first
      ? [
          {
            id: first.id,
            place: places.flatMap(({ place }) => place ?? []).join(" · ") || null,
            places,
            productIds: [
              ...new Set(
                openings.flatMap(({ products }) => products.map(({ productId }) => productId)),
              ),
            ],
            slug: first.slug,
            team: first.team,
            title: first.title,
          },
        ]
      : [];
  });
}

function toPay({
  pay,
  payCurrency,
  payMax,
  payMin,
  payPeriod,
}: BrandOpening): BrandOpeningPay | null {
  return pay === null && payMin === null
    ? null
    : { currency: payCurrency, max: payMax, min: payMin, period: payPeriod, words: pay };
}

function findLines(openingId: string) {
  return db.query.openingLines.findMany({
    orderBy: (row) => [asc(row.position)],
    where: { openingId, position: { isNotNull: true } },
    with: { skills: true, words: true },
  });
}

const PARAGRAPHS: ReadonlySet<string> = new Set(["about", "company"]);

/** In the language asked for, or in the company's own while nobody translated it. */
function readWord(
  { words }: Awaited<ReturnType<typeof findLines>>[number],
  { language, writtenIn }: { language: string | null; writtenIn: string | null },
): string {
  const word =
    words.find((entry) => entry.language === language) ??
    words.find((entry) => entry.language === writtenIn) ??
    words[0];

  return word?.text ?? "";
}

/** Each line in the language asked for, or in the company's own while nobody translated it. */
function toSections({
  language,
  lessons,
  lines,
  writtenIn,
}: {
  language: string | null;
  lessons: ReadonlyMap<string, number>;
  lines: Awaited<ReturnType<typeof findLines>>;
  writtenIn: string | null;
}): BrandOpeningSection[] {
  return OPENING_SECTIONS.flatMap((kind) => {
    const own = lines.filter(({ section }) => section === kind);
    const listed = listItems(own.map((line) => readWord(line, { language: writtenIn, writtenIn })));

    const shown = own.flatMap((line, index) => {
      const { id } = line;
      const text = readWord(line, { language, writtenIn });

      return text
        ? [
            {
              id,
              isListItem: !PARAGRAPHS.has(kind) || listed[index] === true,
              lessons: lessons.get(id) ?? 0,
              text,
            },
          ]
        : [];
    });

    return shown.length > 0 ? [{ kind, lines: shown }] : [];
  });
}

/** One job, closed ones included, since someone may still be preparing for it. */
export async function getBrandOpening({
  brandSlug,
  language,
  openingSlug,
}: {
  brandSlug: string;
  language: string;
  openingSlug: string;
}): Promise<BrandOpeningView | null> {
  "use cache";
  cacheTag(companyNameTag(brandSlug));

  const company = await findPublicCompany(brandSlug);

  if (!company) {
    return null;
  }

  const organizationId = company.id;
  cacheTag(siteTag(organizationId));

  const [opening, open, subscription] = await Promise.all([
    db.query.brandOpenings.findFirst({ where: { organizationId, slug: openingSlug } }),
    listOpen(organizationId),
    findBrandSubscription({ organizationId }),
  ]);

  if (!opening) {
    return null;
  }

  const lines = await findLines(opening.id);
  const languages = company.brandSite?.languages ?? [];
  // A translation stays when the company turns its language off, for when it's back.
  const read = languages.includes(language) ? language : opening.language;

  const lessons = await countLineLessons({
    language: pickSiteLanguage({ language, languages }),
    lines,
    openingId: opening.id,
    organizationId,
  });

  const isTranslated = lines.some(({ words }) => words.some((word) => word.language === read));
  const sections = toSections({ language: read, lessons, lines, writtenIn: opening.language });
  const job = groupByJob(open).find((group) => group.some(({ id }) => id === opening.id));

  return {
    applyUrl: opening.applyUrl,
    asks: sections.find(({ kind }) => kind === "asks")?.lines.map(({ text }) => text) ?? [],
    closesOn: opening.closesOn,
    employment: opening.employment,
    id: opening.id,
    isOpen: opening.status === "open",
    isPaidByCompany: Boolean(company.brandSite?.paysJobPrep && subscription),
    isSharedWithCompany: subscription !== null,
    language: isTranslated ? read : opening.language,
    pay: toPay(opening),
    place: opening.place,
    places: toPlaces(job ?? [opening]),
    postedOn: opening.postedOn,
    sections,
    slug: opening.slug,
    team: opening.team,
    title: opening.title,
    workMode: opening.workMode,
    writtenIn: opening.language,
  };
}
