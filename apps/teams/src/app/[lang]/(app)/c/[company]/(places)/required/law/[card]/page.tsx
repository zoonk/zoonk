import { Duties } from "@/components/required/duties";
import { LawColumns, LawFacts } from "@/components/required/law-facts";
import { LawLines } from "@/components/required/law-lines";
import { LawQuestion } from "@/components/required/law-question";
import { AddCity, NoCourseNote } from "@/components/required/no-course";
import { NotForHere } from "@/components/required/not-for-here";
import { SetUp } from "@/components/required/set-up";
import { readWords } from "@/lib/laws";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import {
  getReadyLawPath,
  getRequiredPath,
  getRequirementPath,
  isPickedLaw,
} from "@/lib/required-paths";
import { getLaw } from "@/lib/required-reads";
import { getLibraryTitle } from "@/lib/required-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { NoticeCard, NoticeCardTitle } from "@zoonk/learn/_components/notice-card";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]">;

async function getCard(params: Props["params"]): Promise<LawCard> {
  const { card } = await params;
  return findLawCard(card) ?? (await missing());
}

async function getName(params: Props["params"]): Promise<string> {
  const [card, locale] = await Promise.all([getCard(params), getAppLocale()]);
  return readWords(card.name, locale);
}

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readLaw(params: Props["params"]) {
  const [locale, { address }, card] = await Promise.all([
    getAppLocale(),
    getMyPlace({ params, place: "required" }),
    getCard(params),
  ]);

  const law = await getLaw(address, card.id);

  const lessons = law.taught === "here" ? await listOurLessons({ cardId: card.id, locale }) : null;

  return { address, card, law, lessons, locale };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [title] = await Promise.all([getName(params), readLaw(params)]);
  return { title };
}

async function Title({ params }: Pick<Props, "params">) {
  return getName(params);
}

async function ReadyLaw({ params, searchParams }: Props) {
  const [t, { address, card, law, lessons, locale }, query] = await Promise.all([
    getExtracted(),
    readLaw(params),
    searchParams,
  ]);

  const { askIds, asksRegionOf, isCityMissing, notForHere, taught, trainingId, ...often } = law;

  if (notForHere?.right && isPickedLaw(query)) {
    redirect({ href: getReadyLawPath(address, notForHere.right.cardId), locale });
  }

  if (trainingId) {
    redirect({ href: getRequirementPath(address, trainingId), locale });
  }

  const isSoon = taught === "soon";

  return (
    <>
      <LawColumns aside={<LawFacts card={card} {...often} />}>
        {asksRegionOf && (
          <LawQuestion company={address} question={{ country: asksRegionOf, kind: "region" }} />
        )}
        {notForHere && <NotForHere company={address} notForHere={notForHere} />}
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
        <LawLines
          askIds={askIds}
          card={card}
          company={address}
          isTaughtHere={taught === "here" || isSoon}
          lessons={lessons}
        />
        <Duties askIds={askIds} card={card} company={address} />
        <NoCourseNote card={card} taught={taught} />
        {isCityMissing && <AddCity company={address} />}
      </LawColumns>
      {!isSoon && !asksRegionOf && (
        <SetUp cardIds={[card.id]} company={address} isGiving={taught === "here"} />
      )}
    </>
  );
}

async function ReadyLawFrame({ params, searchParams }: Props) {
  const [library, { company }] = await Promise.all([getLibraryTitle(), params]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company, "/library"), label: library }}
      title={<Title params={params} />}
    >
      <ReadyLaw params={params} searchParams={searchParams} />
    </PlaceChildPage>
  );
}

export default async function ReadyLawPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={await getLibraryTitle()} />}>
      <ReadyLawFrame {...props} />
    </Suspense>
  );
}
