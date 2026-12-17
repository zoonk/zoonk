"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { type GoalNextStudy, getSetRows } from "@zoonk/learn/session/set-stops";
import { SessionStory } from "@zoonk/learn/session/story/session-story";
import { Story } from "@zoonk/learn/session/story/story";
import { type StoryBeat } from "@zoonk/learn/session/story/story-beats";
import { type StoryHost, StoryHostProvider } from "@zoonk/learn/session/story/story-host";
import { UpNext } from "@zoonk/learn/session/up-next";
import { ADAPTERS, BUDDY, ignore } from "../../design/moments/celebration-specimens";
import { readSet, readStory } from "./next-fixtures";
import { BEATS, DONE, EVERY } from "./story-beat-fixtures";
import { GOAL_ID, HELD, moment } from "./story-fixtures";

const succeed = () => Promise.resolve(true);

const WAIT_QUIZ: NonNullable<React.ComponentProps<typeof UpNext>["warmUp"]> = {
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

type UpNextProps = React.ComponentProps<typeof UpNext>;

const ACTIONS: UpNextProps["actions"] = {
  refresh: ignore,
  skip: () => Promise.resolve(),
  start: succeed,
};

function getNextStop(next: GoalNextStudy): GoalStop | null {
  return getSetRows(next).find((stop) => stop.key === next.nextKey) ?? null;
}

function Next({
  next,
  ...props
}: Partial<Omit<UpNextProps, "next" | "stop">> & { next: GoalNextStudy | null }) {
  const stop = next && getNextStop(next);

  return (
    next &&
    stop && (
      <UpNext
        actions={ACTIONS}
        exitHref="/kit"
        goalId={GOAL_ID}
        next={next}
        stop={stop}
        {...props}
      />
    )
  );
}

const HOST: StoryHost = {
  acceptNextLevel: succeed,
  certificatePath: () => "/kit",
  courseHref: () => "/kit",
  markCertificateShown: ignore,
  markMilestoneShown: ignore,
  reminder: { claim: succeed, signUpHref: null, turnOn: succeed },
  renderUpNext: ({ availability, hosted, next, story }) => (
    <Next availability={availability} hosted={hosted} next={next} story={story} />
  ),
  soundsEnabled: true,
  wearGlasses: succeed,
};

const GUEST_HOST: StoryHost = {
  ...HOST,
  reminder: { claim: succeed, signUpHref: "/kit", turnOn: succeed },
};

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

/** A story that ends on Up next, or leaves for a screen of its own when nothing is ready. */
function Played({
  beats,
  held,
  next,
}: Parameters<typeof moment>[0] & { beats: readonly StoryBeat[] }) {
  return (
    <SessionStory
      beats={beats}
      buddy={BUDDY}
      exitHref="/kit"
      moment={moment({ held, next })}
      onContinue={succeed}
    />
  );
}

/** A review the learner can do while the next lesson waits. */
function getReview(): GoalStop | null {
  const review = readSet("review-next")?.review;
  return review ?? null;
}

const LIVE_BEATS: ReadonlySet<string> = new Set(["week-ask", "week-ask-sunday"]);

function Specimen({ state }: { state: string }) {
  switch (state) {
    case "plain":
      return <Played beats={[DONE]} next="mid-block-review-later" />;
    case "set-end":
      return <Played beats={readStory("block-done")} next="first-block" />;
    case "goal-end":
      return <Played beats={readStory("next-level")} next="finished-level" />;
    case "every":
      return <Played beats={EVERY} next="first-block" />;
    case "limit-after":
      return <Played beats={[DONE]} held={HELD} next="mid-block-review-later" />;
    case "next-lesson":
      return <Next next={readSet("mid-block-review-later")} />;
    case "next-first":
      return <Next next={readSet("first-block")} />;
    case "next-review":
      return <Next next={readSet("review-next")} />;
    case "next-active":
      return <Next next={readSet("lesson-under-way")} />;
    case "next-test":
      return <Next next={readSet("test-next")} />;
    case "next-wait":
      return (
        <Next alternative={getReview()} next={readSet("lesson-being-written")} warmUp={WAIT_QUIZ} />
      );
    case "next-failed":
      return <Next lesson="failed" next={readSet("lesson-being-written")} />;
    case "next-limit":
      return (
        <Next
          alternative={getReview()}
          availability={HELD}
          next={readSet("mid-block-review-later")}
        />
      );
    case "week-ask-guest":
      return <Told beats={BEATS["week-ask"] ?? [DONE]} live />;
    default:
      return <Told beats={BEATS[state] ?? [DONE]} live={LIVE_BEATS.has(state)} />;
  }
}

export function StorySpecimen({ state }: { state: string }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <StoryHostProvider host={state === "week-ask-guest" ? GUEST_HOST : HOST}>
        <Specimen key={state} state={state} />
      </StoryHostProvider>
    </LearnProvider>
  );
}
