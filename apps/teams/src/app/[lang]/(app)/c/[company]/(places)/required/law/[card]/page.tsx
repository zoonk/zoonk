import { AddLawBar } from "@/components/required/add-law";
import { Duties } from "@/components/required/duties";
import { LawColumns, LawFacts } from "@/components/required/law-facts";
import { LawLines } from "@/components/required/law-lines";
import { AskState } from "@/components/required/law-picks";
import { LawWhom } from "@/components/required/law-whom";
import { NoCourseNote } from "@/components/required/no-course";
import { NotForHere } from "@/components/required/not-for-here";
import { getMyPlace } from "@/lib/my-company";
import { readWords } from "@/lib/read-words";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import {
  getReadyLawPath,
  getRequirementPath,
  isPickedLaw,
  readPlaceParam,
} from "@/lib/required-paths";
import { getLaw } from "@/lib/required-reads";
import { getLawsTitle } from "@/lib/required-words";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { listOurLessons } from "@zoonk/core/teams/try/our-lessons";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]">;

async function getCard(params: Props["params"]): Promise<LawCard> {
  const { card } = await params;
  return findLawCard(card) ?? (await missing());
}

/** One read for the page and the tab's name: whichever came first would hold back the other. */
async function readLaw({ params, searchParams }: Props) {
  const [locale, { address }, card, query] = await Promise.all([
    getAppLocale(),
    getMyPlace({ params, place: "required" }),
    getCard(params),
    searchParams,
  ]);

  const place = readPlaceParam(query);
  const law = await getLaw(address, card.id, place);

  const lessons = law.taught === "here" ? await listOurLessons({ cardId: card.id, locale }) : null;

  return {
    address,
    card: readCardIn(card, law.rules.place),
    law,
    lessons,
    locale,
    place: place ?? null,
    query,
  };
}

/** Named for the company's place alone, whichever others the law is for. */
async function readTitle(props: Props): Promise<string> {
  const { law, locale } = await readLaw(props);
  return readWords(law.name, locale);
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: await readTitle(props) };
}

async function Title(props: Props) {
  return readTitle(props);
}

async function ReadyLaw(props: Props) {
  const { address, card, law, lessons, locale, place, query } = await readLaw(props);
  const { askIds, asksRegionOf, notForHere, rules, taught, trainingId, whom } = law;

  if (notForHere?.right && isPickedLaw(query)) {
    redirect({ href: getReadyLawPath(address, notForHere.right.cardId), locale });
  }

  if (trainingId) {
    redirect({ href: getRequirementPath(address, trainingId), locale });
  }

  // What it asks is another thing in each state, so nothing of it is said before this one is known.
  if (asksRegionOf) {
    return <AskState company={address} country={asksRegionOf} isElsewhere={place !== null} />;
  }

  return (
    <>
      <LawColumns aside={<LawFacts card={card} rules={rules} />}>
        {notForHere && <NotForHere company={address} notForHere={notForHere} />}
        <LawWhom card={card} textIds={rules.texts} whom={whom} />
        <LawLines
          askIds={askIds}
          card={card}
          company={address}
          isTaughtHere={taught === "here" || taught === "soon"}
          lessons={lessons}
          place={rules.place}
        />
        <Duties
          askIds={askIds}
          card={card}
          company={address}
          place={rules.place}
          textIds={rules.texts}
        />
        <NoCourseNote taught={taught} />
      </LawColumns>
      <AddLawBar
        cardId={card.id}
        company={address}
        hasCourse={taught === "here"}
        place={place}
        schedules={card.schedules?.map(({ id, words }) => ({
          id,
          words: readWords(words, locale),
        }))}
      />
    </>
  );
}

async function ReadyLawFrame({ params, searchParams }: Props) {
  const [{ company }, query] = await Promise.all([params, searchParams]);

  return (
    <PlaceChildPage
      back={await getRequiredBack({ company, query, usual: "laws" })}
      title={<Title params={params} searchParams={searchParams} />}
    >
      <ReadyLaw params={params} searchParams={searchParams} />
    </PlaceChildPage>
  );
}

export default async function ReadyLawPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton back={await getLawsTitle()} />}>
      <ReadyLawFrame {...props} />
    </Suspense>
  );
}
