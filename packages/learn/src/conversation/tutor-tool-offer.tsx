"use client";

import { type TutorToolOffer } from "@zoonk/core/lesson-questions/tutor-tool-offer-contract";
import { CrosshairIcon, FastForwardIcon, PlayIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { KindDot } from "../_components/kind-tile";
import {
  type TestOutStart,
  TestOutStartStatus,
  useTestOutStart,
} from "../_components/test-out-start-link";
import { useMockEntryDescription } from "../mock/mock-entry";
import { ContentCountryOffer, HomeCountryOffer } from "./tutor-country-offer";
import {
  EssayOffer,
  MistakesOffer,
  PlaceOffer,
  PlusOffer,
  PronunciationOffer,
  StartGoalOffer,
} from "./tutor-feature-offers";
import {
  OfferAction,
  OfferButton,
  OfferCard,
  OfferLink,
  OfferTile,
  usePracticeVerb,
} from "./tutor-offer-card";
import { VarietyOffer } from "./tutor-variety-offer";

export type TutorToolActions = {
  /** The goal's content country; null for none, or for a goal this screen hasn't loaded. */
  getGoalContentCountry: (goalId: string) => string | null;
  /** The goal's saved country; null for none, or for a goal this screen hasn't loaded. */
  getGoalRegion: (goalId: string) => string | null;
  /** Where the learner lives; null when they haven't said, or before this screen knows. */
  getHomeCountry: () => string | null;
  hrefs: {
    call: (input: { chapterId: string; goalId: string }) => string;
    chooseFocus: (goalId: string) => string;
    chooseMock: string;
    course: (course: { brandSlug: string; slug: string }) => string;
    memory: string;
    mistakes: string;
    pronunciation: string;
    stats: string;
    subject: (key: string) => string;
  };
  /** Starts goal setup with these words and opens it. */
  sendGoal: (goal: string) => void;
  /** Resolves to whether the content country saved on the goal, once `getGoalContentCountry` says it. */
  setGoalContentCountry: (input: { country: string; goalId: string }) => Promise<boolean>;
  /** Resolves to whether the country saved on the goal, once `getGoalRegion` says it. */
  setGoalRegion: (input: { goalId: string; region: string }) => Promise<boolean>;
  /** Resolves to whether where the learner lives saved, once `getHomeCountry` says it. */
  setHomeCountry: (country: string) => Promise<boolean>;
  startTestOut: (input: { chapterId: string; goalId: string }) => Promise<TestOutStart>;
};

function ChapterTestOffer({
  actions,
  offer,
}: {
  actions: TutorToolActions;
  offer: Extract<TutorToolOffer, { kind: "chapterTest" }>;
}) {
  const t = useExtracted();
  const { chapterId, goalId } = offer;
  const test = useTestOutStart(() => actions.startTestOut({ chapterId, goalId }));

  return (
    <OfferCard
      description={t(
        "{lessons, plural, one {Pass it to skip # lesson you already know.} other {Pass it to skip up to # lessons you already know.}}",
        { lessons: offer.lessonsLeft },
      )}
      tile={
        <OfferTile>
          <FastForwardIcon />
        </OfferTile>
      }
      title={t("Test: {chapter}", { chapter: offer.chapterTitle })}
    >
      <OfferButton busy={test.opening} icon={<PlayIcon aria-hidden="true" />} onClick={test.start}>
        {t("Take the test")}
      </OfferButton>
      <TestOutStartStatus isPending={test.isPending} result={test.result} />
    </OfferCard>
  );
}

function ChooseFocusOffer({ href }: { href: string }) {
  const t = useExtracted();

  return (
    <OfferCard
      description={t("Find which subjects should get more of your study time.")}
      tile={
        <OfferTile>
          <CrosshairIcon />
        </OfferTile>
      }
      title={t("Choose where to focus")}
    >
      <OfferLink href={href}>
        {t({ description: "[open-action] Opens what the row or card shows.", message: "Open" })}
      </OfferLink>
    </OfferCard>
  );
}

function CallOfferDescription({
  call,
}: {
  call: Extract<TutorToolOffer, { kind: "conversationCall" }>["call"];
}) {
  const t = useExtracted();
  const { character } = call;

  if (call.paused) {
    return t("Calls are paused for everyone right now. Try again later.");
  }

  return character
    ? t("A short call out loud with {name}, {role}.", {
        name: character.name,
        role: character.role,
      })
    : t("A short call out loud, at your level.");
}

function ConversationCallOffer({
  actions,
  offer,
}: {
  actions: TutorToolActions;
  offer: Extract<TutorToolOffer, { kind: "conversationCall" }>;
}) {
  const practice = usePracticeVerb();

  const { paused } = offer.call;

  return (
    <OfferCard
      description={<CallOfferDescription call={offer.call} />}
      tile={
        <OfferTile>
          <KindDot kind="conversation" />
        </OfferTile>
      }
      title={offer.unitTitle}
    >
      {!paused && <OfferLink href={actions.hrefs.call(offer)}>{practice}</OfferLink>}
    </OfferCard>
  );
}

function MockExamOffer({
  href,
  offer,
}: {
  href: string;
  offer: Extract<TutorToolOffer, { kind: "mockExam" }>;
}) {
  const t = useExtracted();
  const locked = offer.access === "plusRequired";

  const description = useMockEntryDescription({ bySubject: offer.subjects.length > 0 });

  return (
    <OfferCard
      description={description}
      tile={
        <OfferTile>
          <KindDot kind="mock" />
        </OfferTile>
      }
      title={t("Take a mock exam")}
    >
      <OfferAction gate={locked ? t("Mock exams need a subscription") : null} href={href}>
        {t("Choose")}
      </OfferAction>
    </OfferCard>
  );
}

export function TutorToolOfferCard({
  actions,
  offer,
}: {
  actions: TutorToolActions;
  offer: TutorToolOffer;
}) {
  const { hrefs } = actions;

  switch (offer.kind) {
    case "startGoal":
      return <StartGoalOffer courseHref={hrefs.course} offer={offer} onStart={actions.sendGoal} />;
    case "chapterTest":
      return <ChapterTestOffer actions={actions} offer={offer} />;
    case "chooseFocus":
      return <ChooseFocusOffer href={hrefs.chooseFocus(offer.goalId)} />;
    case "mockExam":
      return <MockExamOffer href={hrefs.chooseMock} offer={offer} />;
    case "essay":
      return <EssayOffer href={hrefs.subject(offer.subjectKey)} offer={offer} />;
    case "mistakes":
      return <MistakesOffer href={hrefs.mistakes} />;
    case "conversationCall":
      return <ConversationCallOffer actions={actions} offer={offer} />;
    case "pronunciation":
      return <PronunciationOffer href={hrefs.pronunciation} offer={offer} />;
    case "stats":
    case "memory":
      return <PlaceOffer href={hrefs[offer.kind]} kind={offer.kind} />;
    case "logbook":
      return null;
    case "plus":
      return <PlusOffer offer={offer} />;
    case "variety":
      return (
        <VarietyOffer
          offer={offer}
          onApply={() =>
            actions.setGoalRegion({ goalId: offer.goalId, region: offer.targetRegion })
          }
          saved={actions.getGoalRegion(offer.goalId) === offer.targetRegion}
        />
      );
    case "contentCountry":
      return (
        <ContentCountryOffer
          offer={offer}
          onApply={() =>
            actions.setGoalContentCountry({ country: offer.country, goalId: offer.goalId })
          }
          saved={actions.getGoalContentCountry(offer.goalId) === offer.country}
        />
      );
    case "homeCountry":
      return (
        <HomeCountryOffer
          offer={offer}
          onApply={() => actions.setHomeCountry(offer.country)}
          saved={actions.getHomeCountry() === offer.country}
        />
      );
    default:
      return offer satisfies never;
  }
}
