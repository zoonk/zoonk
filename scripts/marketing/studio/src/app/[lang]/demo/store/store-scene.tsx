"use client";
import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { CAST, getCastName } from "@/lib/public/cast";
import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { GoalBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { RevealBody } from "@zoonk/learn/onboarding/steps/reveal-body";
import { BuddyFigure } from "@zoonk/ui/components/buddy";
import { TricksterFigure } from "@zoonk/ui/components/trickster";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { DemoCall } from "../../../../demo/demo-call";
import { DemoDuel } from "../../../../demo/demo-duel";
import { type DemoDuelStory } from "../../../../demo/demo-duel-story";
import { type DemoMockStory } from "../../../../demo/demo-mock";
import { type DemoReviewStory } from "../../../../demo/demo-practice-story";
import { DemoMockResult } from "../../../../demo/demo-screens";
import { DemoTutor } from "../../../../demo/demo-tutor";
import { type StoreExamples } from "../../../../store/store-examples";
import { StoreLesson } from "./store-lesson";
import { LiveExample, TimedExample } from "./store-practice";

type Plan = { goal: string; title: string; id: string; next: GoalNext | null };

type Props = {
  duel: DemoDuelStory;
  result: DemoMockStory;
  examples: StoreExamples;
  call: LanguageConversationView;
  locale: SupportedLocale;
  plans: Plan[];
  review: DemoReviewStory;
};

function Field({ words }: { words: string }) {
  const goal = useGoalFieldAction({ onSend: () => null });

  return (
    <div className="p-4">
      <GoalBox defaultValue={words} goal={goal} />
    </div>
  );
}

/** A post's Zu is one size in every mood; a store picture's belt also sets how grown the buddy is. */
const POST_MOODS = ["cheer", "happy", "kind", "sleepy", "think", "wow"] as const;

const COVER_BUDDIES = ["beep", "noodle", "otto"] as const;

function Artwork() {
  return (
    <>
      <div data-art="kind">
        <BuddyFigure kind="zu" energy={0.8} studiedToday beltColor="yellow" expression="kind" />
      </div>
      <div data-art="cheer">
        <BuddyFigure kind="zu" energy={0.8} studiedToday beltColor="blue" expression="cheer" />
      </div>
      <div data-art="happy">
        <BuddyFigure kind="zu" energy={0.8} studiedToday beltColor="green" expression="happy" />
      </div>
      {CAST.map((pose) => (
        <div data-art={`site-${getCastName(pose)}`} key={getCastName(pose)}>
          {pose.kind === "trickster" ? (
            <TricksterFigure expression={pose.expression} />
          ) : (
            <BuddyFigure {...pose} energy={0.8} studiedToday />
          )}
        </div>
      ))}
      {POST_MOODS.map((mood) => (
        <div data-art={`zu-${mood}`} key={mood}>
          <BuddyFigure kind="zu" energy={0.8} studiedToday beltColor="blue" expression={mood} />
        </div>
      ))}
      {COVER_BUDDIES.map((kind) => (
        <div data-art={`${kind}-happy`} key={kind}>
          <BuddyFigure kind={kind} energy={0.8} studiedToday beltColor="blue" expression="happy" />
        </div>
      ))}
      <div data-art="trickster-sly">
        <TricksterFigure expression="sly" />
      </div>
      <div data-art="trickster-defeated">
        <TricksterFigure cracks={2} expression="defeated" />
      </div>
    </>
  );
}

function Subject({
  result,
  duel,
  call,
  examples,
  locale,
  plans,
  review,
  frame,
}: Props & { frame: string }) {
  const [scene = "ready", id = "plan"] = frame.split(".");
  const selected = plans.find((plan) => plan.id === id);

  if (scene === "goal") {
    return <Field words={id === "earth" ? examples.earth.goal : (selected?.goal ?? "")} />;
  }

  if (scene === "ready" && selected) {
    return (
      <OnboardingFrame>
        <RevealBody
          goalName={selected.title}
          goalId="store"
          markRevealed={() => Promise.resolve(true)}
          openStop={() => Promise.resolve(true)}
          toToday={() => null}
          revealed={{
            next: selected.next,
            plan: { examDate: null, examDocument: "notice", notice: null, ready: true, stages: [] },
          }}
        />
      </OnboardingFrame>
    );
  }

  if (scene === "tutor") {
    return (
      <div className="p-4">
        <DemoTutor
          tutor={{
            greeting: "",
            turns: examples.turns.map((turn) => ({ ...turn, planChange: null })),
          }}
        />
      </div>
    );
  }

  if (scene === "call" || scene === "intro") {
    const conversation =
      id === "en-US"
        ? {
            ...call,
            situation: "You’re calling the landlord about an apartment for rent.",
            title: "Renting an apartment",
          }
        : call;

    return scene === "call" ? (
      <LiveExample conversation={conversation} />
    ) : (
      <DemoCall back="#" call={conversation} />
    );
  }

  if (scene === "result") {
    return (
      <div className="p-4">
        <DemoMockResult mock={result} />
      </div>
    );
  }

  if (scene === "duelWide") {
    return <DemoDuel back="#" duel={duel} />;
  }

  if (scene === "mock" || scene === "timed") {
    return <TimedExample review={review} locale={scene === "timed" ? locale : undefined} />;
  }

  if (scene === "art") {
    return <Artwork />;
  }

  return <StoreLesson examples={examples} locale={locale} scene={scene} id={id} />;
}

export function StoreScene(props: Props) {
  const mounted = useIsMounted();

  const frame = mounted && location.hash.length > 1 ? location.hash.slice(1) : "ready.plan";

  return (
    <DemoLearnProvider>
      <div
        data-store-scene={mounted ? frame : undefined}
        data-layers={JSON.stringify(props.examples.earth.labels.slice(0, 2))}
      >
        <Subject {...props} frame={frame} />
      </div>
    </DemoLearnProvider>
  );
}
