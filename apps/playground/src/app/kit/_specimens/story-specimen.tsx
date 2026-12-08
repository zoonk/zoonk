"use client";

import { LearnProvider } from "@zoonk/learn/learn-provider";
import { NextStop, type NextStopLesson } from "@zoonk/learn/session/next-stop";
import { type StudyBlock, type StudySessionSummary } from "@zoonk/learn/session/session-types";
import { SessionStory } from "@zoonk/learn/session/story/session-story";
import { Story } from "@zoonk/learn/session/story/story";
import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { SessionSummary } from "@zoonk/learn/session/summary/session-summary";
import { ADAPTERS, BUDDY, ignore } from "../../design/moments/celebration-specimens";
import { BEATS, DONE, LONG, MISSION } from "./story-beat-fixtures";
import {
  type Availability,
  DAY,
  DAY_MS,
  GOAL_ID,
  HELD,
  LESSON_NEXT,
  MONDAY,
  PRACTICE,
  REVIEW,
  TODAY_INDEX,
  moment,
  summary,
} from "./story-fixtures";

const succeed = () => Promise.resolve(true);

type ReminderView = NonNullable<React.ComponentProps<typeof SessionSummary>["reminder"]>;

const WAIT_QUIZ: NonNullable<React.ComponentProps<typeof NextStop>["warmUp"]> = {
  cards: [
    {
      id: "light",
      options: [
        { correct: true, id: "a", text: "Violet" },
        { correct: false, id: "b", text: "Red" },
      ],
      question: "Which color of visible light carries more energy per photon?",
      reveal: "Violet light has a shorter wavelength, so each photon carries more energy.",
    },
    {
      id: "atom",
      options: [
        { correct: false, id: "a", text: "Electron" },
        { correct: true, id: "b", text: "Proton" },
      ],
      question: "Which particle has a positive charge?",
      reveal: "Protons carry a positive charge.",
    },
  ],
  id: "while-writing",
  language: "en",
};

function UpNext({
  availability,
  lesson = "ready",
  next = LESSON_NEXT,
  started = true,
  story = null,
}: {
  availability?: Availability;
  lesson?: NextStopLesson;
  next?: StudyBlock;
  started?: boolean;
  story?: Parameters<NonNullable<StoryHost["renderUpNext"]>>[0]["story"] | null;
}) {
  const waits = lesson !== "ready" || availability?.status === "limitReached";

  const day = DAY.map((step): StudyBlock => {
    if (step.position === next.position) {
      return next;
    }

    return { ...step, status: started && step.position < next.position ? "completed" : "pending" };
  });

  return (
    <NextStop
      actions={{ refresh: ignore, skip: () => Promise.resolve(), start: succeed, stop: succeed }}
      alternative={waits ? PRACTICE : null}
      availability={availability ?? null}
      block={next}
      blocks={day}
      exitHref="/kit"
      generationId={null}
      goalId={GOAL_ID}
      lesson={lesson}
      minutesLeft={16}
      notWritten={null}
      sessionBar={{ completed: started ? next.position : 0, total: day.length }}
      story={story}
      warmUp={lesson === "writing" ? WAIT_QUIZ : null}
    />
  );
}

const HOST: StoryHost = {
  certificatePath: () => "/kit",
  markCertificateShown: ignore,
  markMilestoneShown: ignore,
  renderUpNext: ({ moment: result, story }) => (
    <UpNext availability={result.next?.availability} story={story} />
  ),
  soundsEnabled: true,
  wearGlasses: succeed,
};

const REMINDER: ReminderView = {
  email: { address: "ana@example.com", on: false },
  push: { on: false, phone: null },
  quiet: false,
  time: "21:00",
  timeZone: "America/Sao_Paulo",
};

const GUEST_REMINDER: ReminderView = { ...REMINDER, email: { address: null, on: false } };

function DayEnd({
  firstVisit,
  guest = false,
  stopped = false,
  ...input
}: Partial<StudySessionSummary> & { firstVisit: boolean; guest?: boolean; stopped?: boolean }) {
  return (
    <SessionSummary
      actions={{ keepGoing: succeed, refresh: ignore, visit: () => Promise.resolve(firstVisit) }}
      day={{ blocks: DAY, minutesLeft: 16, nextPosition: LESSON_NEXT.position }}
      exitHref="/kit"
      goalKind="learn"
      localDate={new Date(MONDAY + TODAY_INDEX * DAY_MS)}
      mistakesHref="/kit"
      reminder={guest ? GUEST_REMINDER : REMINDER}
      reminderActions={{ claim: succeed, setEmailReminder: succeed, signUpHref: "/kit" }}
      signUpHref={guest ? "/kit" : null}
      stopped={stopped}
      summary={summary(input)}
    />
  );
}

function Told({ beats, live }: { beats: readonly StoryBeat[]; live: boolean }) {
  return (
    <Story
      beats={beats}
      exitHref="/kit"
      facts={{ buddy: BUDDY, goalId: null, testedOut: false }}
      live={live}
      onDone={succeed}
      track={ignore}
    />
  );
}

function Specimen({ state }: { state: string }) {
  switch (state) {
    case "plain":
      return (
        <SessionStory
          beats={[DONE]}
          buddy={BUDDY}
          exitHref="/kit"
          moment={moment()}
          onContinue={succeed}
        />
      );
    case "long":
      return (
        <SessionStory
          beats={LONG}
          buddy={BUDDY}
          exitHref="/kit"
          moment={moment()}
          onContinue={succeed}
        />
      );
    case "limit-after":
      return (
        <SessionStory
          beats={[DONE]}
          buddy={BUDDY}
          exitHref="/kit"
          moment={moment({ availability: HELD })}
          onContinue={succeed}
        />
      );
    case "last":
      return (
        <SessionStory
          beats={[DONE, MISSION]}
          buddy={BUDDY}
          exitHref="/kit"
          moment={moment({ next: null })}
          onContinue={succeed}
        />
      );
    case "next-lesson":
      return <UpNext />;
    case "next-first":
      return <UpNext next={{ ...REVIEW, status: "pending" }} started={false} />;
    case "next-review":
      return <UpNext next={{ ...REVIEW, position: 2, status: "pending" }} />;
    case "next-practice":
      return <UpNext next={PRACTICE} />;
    case "next-wait":
      return <UpNext lesson="writing" />;
    case "next-failed":
      return <UpNext lesson="failed" />;
    case "next-limit":
      return <UpNext availability={HELD} />;
    case "day-end":
      return <DayEnd firstVisit />;
    case "day-still":
      return <DayEnd firstVisit={false} mistakesSaved={2} />;
    case "day-plain":
      return (
        <DayEnd
          firstVisit
          progress={{ after: 0.38, before: 0.38 }}
          reminderOffer={null}
          tomorrow={null}
        />
      );
    case "day-guest":
      return <DayEnd firstVisit guest progress={{ after: null, before: null }} />;
    case "day-stopped":
      return <DayEnd brainPower={7} finished={false} firstVisit minutes={4} stopped />;
    default:
      return <Told beats={BEATS[state] ?? [DONE]} live={false} />;
  }
}

export function StorySpecimen({ state }: { state: string }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <StoryHostProvider host={HOST}>
        <Specimen key={state} state={state} />
      </StoryHostProvider>
    </LearnProvider>
  );
}
