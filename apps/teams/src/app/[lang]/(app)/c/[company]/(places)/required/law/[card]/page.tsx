import { Duties } from "@/components/required/duties";
import { LawColumns, LawFacts } from "@/components/required/law-facts";
import { LawLines } from "@/components/required/law-lines";
import { AddCity, NoCourseNote } from "@/components/required/no-course";
import { SetUp } from "@/components/required/set-up";
import { readWords } from "@/lib/laws";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath, getRequirementPath } from "@/lib/required-paths";
import { getLawList } from "@/lib/required-reads";
import { getLibraryTitle } from "@/lib/required-words";
import { getWayTaught, isTaughtHere } from "@zoonk/core/requirements/course-hours";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { getLawDates } from "@zoonk/core/teams/required/law-dates";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { NoticeCard, NoticeCardTitle } from "@zoonk/learn/_components/notice-card";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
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

/** What the page says of it here. The tab's name comes with it: whichever came first would hold back the other. */
async function readLaw(params: Props["params"]) {
  const [locale, { address }, card] = await Promise.all([
    getAppLocale(),
    getMyPlace({ params, place: "required" }),
    getCard(params),
  ]);

  const { laws, place: here } = await getLawList(address);
  const law = laws.find(({ cardId }) => cardId === card.id);
  const [place] = card.places;
  const taught = law?.taught ?? getWayTaught(card, { place: place ?? { country: "" } });
  const lessons = taught === "here" ? await listOurLessons({ cardId: card.id, locale }) : null;
  return { address, card, here, law, lessons, locale, taught };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [title] = await Promise.all([getName(params), readLaw(params)]);
  return { title };
}

async function Title({ params }: Pick<Props, "params">) {
  return getName(params);
}

/** A law's course before it's on the company's list. */
async function ReadyLaw({ params }: Pick<Props, "params">) {
  const [t, { address, card, here, law, lessons, locale, taught }] = await Promise.all([
    getExtracted(),
    readLaw(params),
  ]);

  if (law?.trainingId) {
    redirect({ href: getRequirementPath(address, law.trainingId), locale });
  }

  const [place] = card.places;
  // A law of another place isn't on this company's list, so its own place says how often.
  const often = law ?? getLawDates(card, { place: place ?? { country: "" } });
  const isSoon = taught === "soon";

  const isCityMissing =
    taught === "elsewhere" &&
    here.city === null &&
    isTaughtHere(card, {
      place: { city: "", country: here.country, ...(here.region && { region: here.region }) },
    });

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
        <LawLines
          card={card}
          company={address}
          isTaughtHere={taught === "here" || isSoon}
          lessons={lessons}
        />
        <Duties card={card} company={address} />
        <NoCourseNote card={card} taught={taught} />
        {isCityMissing && <AddCity company={address} />}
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
      title={<Title params={params} />}
    >
      <ReadyLaw params={params} />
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
