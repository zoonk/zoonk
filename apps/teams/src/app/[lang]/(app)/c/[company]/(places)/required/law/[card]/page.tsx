import { AddLawBar } from "@/components/required/add-law";
import { CompanyLines } from "@/components/required/law-asks";
import { LawLines } from "@/components/required/law-lines";
import { AskState } from "@/components/required/law-picks";
import { LawFactList, LawHead, LawMore, LawTexts } from "@/components/required/law-reading";
import { NoCourseNote } from "@/components/required/no-course";
import { OtherPlace } from "@/components/required/other-place";
import { readDraft } from "@/lib/draft-param";
import { getMyPlace } from "@/lib/my-company";
import { readWords } from "@/lib/read-words";
import { missing } from "@/lib/ready-or-missing";
import { getRequiredBack } from "@/lib/required-back";
import {
  getReadyLawPath,
  getRequirementPath,
  isPickedLaw,
  readFrom,
  readPlaceParam,
} from "@/lib/required-paths";
import { getLaw } from "@/lib/required-reads";
import { getLawsTitle } from "@/lib/required-words";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { readOurCourse } from "@zoonk/core/teams/required/read-our-course";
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

  const ours = law.taught === "here" ? await readOurCourse({ cardId: card.id, locale }) : null;

  return {
    address,
    card: readCardIn(card, law.rules.place),
    law,
    lessons: ours?.lessons ?? null,
    locale,
    place: place ?? null,
    query,
  };
}

/** Named for the company's place alone, whichever others the law is for. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { law, locale } = await readLaw(props);
  return { title: readWords(law.name, locale) };
}

async function ReadyLaw(props: Props) {
  const { address, card, law, lessons, locale, place, query } = await readLaw(props);
  const { askIds, asksRegionOf, notForHere, rules, taught, trainingId, whom } = law;

  if (isPickedLaw(query) && notForHere?.right) {
    redirect({ href: getReadyLawPath(address, notForHere.right.cardId), locale });
  }

  if (isPickedLaw(query) && trainingId) {
    redirect({ href: getRequirementPath(address, trainingId), locale });
  }

  // What it asks is another thing in each state, so nothing of it is said before this one is known.
  if (asksRegionOf) {
    return <AskState company={address} country={asksRegionOf} isElsewhere={place !== null} />;
  }

  return (
    <>
      <div className="max-w-column flex flex-col gap-7">
        {notForHere && <OtherPlace company={address} notForHere={notForHere} />}
        <NoCourseNote taught={taught} />
        <LawFactList card={card} rules={rules} whom={whom} />
        <LawTexts card={card} rules={rules} />
        <LawLines
          askIds={askIds}
          card={card}
          company={address}
          isTaughtHere={taught === "here"}
          lessons={lessons}
          place={rules.place}
        />
        <CompanyLines askIds={askIds} card={card} place={rules.place} />
        <LawMore card={card} rules={rules} />
      </div>
      {!trainingId && (
        <AddLawBar
          cardId={card.id}
          company={address}
          hasCourse={taught === "here"}
          insteadOf={readDraft(query)}
          place={place}
          schedules={card.schedules?.map(({ id, words }) => ({
            id,
            words: readWords(words, locale),
          }))}
        />
      )}
    </>
  );
}

async function ReadyLawFrame(props: Props) {
  const { address, card, law, locale, query } = await readLaw(props);
  const { name, trainingId } = law;

  return (
    <PlaceChildPage
      back={
        trainingId && readFrom(query) === undefined
          ? { href: getRequirementPath(address, trainingId), label: readWords(name, locale) }
          : await getRequiredBack({ company: address, query, usual: "laws" })
      }
      header={<LawHead card={card} {...law} />}
    >
      <ReadyLaw {...props} />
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
