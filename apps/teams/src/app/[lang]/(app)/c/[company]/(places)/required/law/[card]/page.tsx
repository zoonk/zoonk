import { LawColumns, LawFacts } from "@/components/required/law-facts";
import { LawLines } from "@/components/required/law-lines";
import { SetUp } from "@/components/required/set-up";
import { readWords } from "@/lib/laws";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { getLawList } from "@/lib/required-reads";
import { getLibraryTitle } from "@/lib/required-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard, hasLessons } from "@zoonk/core/requirements/requirements";
import { getLawDates } from "@zoonk/core/teams/required/law-dates";
import { NoticeCard, NoticeCardTitle } from "@zoonk/learn/_components/notice-card";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]">;

async function getCard(params: Props["params"]): Promise<LawCard> {
  const { card } = await params;
  return findLawCard(card) ?? notFound();
}

async function getName(params: Props["params"]): Promise<string> {
  const [card, locale] = await Promise.all([getCard(params), getAppLocale()]);
  return readWords(card.name, locale);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: await getName(params) };
}

async function Title({ params }: Pick<Props, "params">) {
  return getName(params);
}

/** A law's course before it's on the company's list. */
async function ReadyLaw({ params }: Pick<Props, "params">) {
  const [t, locale, { address }, card] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    getMyPlace({ params, place: "required" }),
    getCard(params),
  ]);

  const { laws } = await getLawList(address);
  const law = laws.find(({ cardId }) => cardId === card.id);

  if (law?.trainingId) {
    redirect({ href: getRequirementPath(address, law.trainingId), locale });
  }

  const [place] = card.places;
  // A law of another place isn't on this company's list, so its own place says how often.
  const often = law ?? getLawDates(card, { place: place ?? { country: "" } });
  const isSoon = law?.taught === "soon";

  return (
    <>
      <LawColumns aside={<LawFacts card={card} {...often} />}>
        {isSoon && (
          <NoticeCard>
            <NoticeCardTitle>
              {t({
                description: "Over a course on a law that we haven't finished writing.",
                message: "We’re still writing this course",
              })}
            </NoticeCardTitle>
          </NoticeCard>
        )}
        <LawLines asks={card.asks} card={card} />
        {!hasLessons(card) && (
          <p className="text-muted-foreground max-w-prose text-sm">
            {t({
              description: "On the page of a training that a person has to teach.",
              message:
                "A person has to teach this one. Record who taught it and when, and we’ll keep the dates.",
            })}
          </p>
        )}
      </LawColumns>
      {!isSoon && <SetUp cardIds={[card.id]} company={address} />}
    </>
  );
}

async function ReadyLawFrame({ params }: Props) {
  const [library, { company }] = await Promise.all([getLibraryTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company, "/library"), label: library }}
      className="gap-9"
      title={
        <Suspense fallback={<PendingTitle />}>
          <Title params={params} />
        </Suspense>
      }
    >
      <Suspense fallback={<RowsSkeleton />}>
        <ReadyLaw params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function ReadyLawPage(props: Props) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <ReadyLawFrame {...props} />
    </Suspense>
  );
}
