import { useLawTitle } from "@/components/laws/law-titles";
import { AddLaw } from "@/components/required/add-law";
import { LawBody } from "@/components/required/law-body";
import { LawCover } from "@/components/required/law-cover";
import { LawHead } from "@/components/required/law-head";
import { AskState } from "@/components/required/law-picks";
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
  readPlaceParam,
} from "@/lib/required-paths";
import { getLaw } from "@/lib/required-reads";
import { getLawsTitle } from "@/lib/required-words";
import { readCardIn } from "@zoonk/core/requirements/card-in";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { type OurCourse, readOurCourse } from "@zoonk/core/teams/required/read-our-course";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { redirect } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/law/[card]">;

async function getCard(params: Props["params"]): Promise<LawCard> {
  const { card } = await params;
  return findLawCard(card) ?? (await missing());
}

/** The law's own read is the one the tab's name waits for too: whichever came first would hold back the other. */
async function readLaw({ params, searchParams }: Props) {
  const [locale, { address }, card, query] = await Promise.all([
    getAppLocale(),
    getMyPlace({ params, place: "required" }),
    getCard(params),
    searchParams,
  ]);

  const place = readPlaceParam(query);
  return { address, card, law: await getLaw(address, card.id, place), locale, place, query };
}

/** Named for the company's place alone, whichever others the law is for. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { law, locale } = await readLaw(props);
  return { title: readWords(law.name, locale) };
}

type ShownLaw = Awaited<ReturnType<typeof readLaw>> & { course: OurCourse | null };

function ReadyLaw({ address, card: whole, course, law, locale, place, query }: ShownLaw) {
  const titleOf = useLawTitle();
  const card = readCardIn(whole, law.rules.place);
  const { askIds, asksRegionOf, name, notForHere, picture, rules, taught } = law;
  const title = titleOf(card.id, name);

  // What it asks is another thing in each state, so nothing of it is said before this one is known.
  if (asksRegionOf) {
    return (
      <>
        <LawHead card={card} picture={picture} rules={rules} taught={taught} title={title} />
        <AskState company={address} country={asksRegionOf} isElsewhere={place !== undefined} />
      </>
    );
  }

  const shown = { askIds, card, picture, rules, taught, title };

  const adding = {
    cardId: card.id,
    company: address,
    insteadOf: readDraft(query),
    place: place ?? null,
    schedules: card.schedules?.map(({ id, words }) => ({ id, words: readWords(words, locale) })),
    taught,
  };

  // Whoever has people there finds it under that place (`LawsPlace`), where it can be added.
  const first = notForHere && <OtherPlace company={address} notForHere={notForHere} />;

  if (!course) {
    return (
      <LawCover action={!notForHere && <AddLaw size="lg" {...adding} />} first={first} {...shown} />
    );
  }

  return (
    <>
      <LawBody company={address} course={course} first={first} {...shown} />
      {!notForHere && (
        <BottomBar>
          <BottomBarActions>
            <AddLaw {...adding} />
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}

async function ReadyLawFrame(props: Props) {
  const shown = await readLaw(props);
  const { address, card, law, locale, query } = shown;
  const { notForHere, trainingId } = law;

  if (isPickedLaw(query) && notForHere?.right) {
    redirect({ href: getReadyLawPath(address, notForHere.right.cardId), locale });
  }

  // On the list already, its own page says all of this beside who has it.
  if (trainingId) {
    redirect({ href: getRequirementPath(address, trainingId), locale });
  }

  const course = law.taught === "here" ? await readOurCourse({ cardId: card.id, locale }) : null;

  return (
    // Its name is drawn beside the law, which starts level with it.
    <PlaceChildPage
      back={await getRequiredBack({ company: address, query, usual: "laws" })}
      header={false}
    >
      <ReadyLaw course={course} {...shown} />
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
