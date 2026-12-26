import { NotFoundScreen } from "@/components/not-found-screen";
import { LawPage, getLawMetadata } from "@/components/pages/law-page";
import { getLawLocales } from "@/lib/laws";
import { findLawCourse } from "@zoonk/core/requirements/course-hours";
import { findLawCard, lawCards } from "@zoonk/core/requirements/requirements";
import { listReadyLaws } from "@zoonk/core/teams/required/list-ready-laws";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/required/[law]">;

export const ensureStatic = "navigation";

/**
 * Only in the languages of its card: `getLawRedirects` sends the others to English. Next.js wants a page for
 * every language, so one no card speaks builds the first, which nobody reaches.
 */
export function generateStaticParams({ params }: { params: Awaited<Props["params"]> }) {
  const spoken = lawCards.filter((card) =>
    getLawLocales(card).some((locale) => locale === params.lang),
  );

  const built = spoken.length > 0 ? spoken : lawCards.slice(0, 1);
  return built.map(({ id }) => ({ law: id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { law } = await params;
  const card = findLawCard(law);
  return card ? getLawMetadata(card) : getNotFoundMetadata();
}

export default async function Page({ params }: Props) {
  const [{ law }, locale, ready] = await Promise.all([params, getAppLocale(), listReadyLaws()]);
  const card = findLawCard(law);

  return card ? (
    <LawPage
      card={card}
      isReady={findLawCourse(card) !== null && (ready[card.id]?.includes(locale) ?? false)}
    />
  ) : (
    <NotFoundPage>
      <NotFoundScreen />
    </NotFoundPage>
  );
}
