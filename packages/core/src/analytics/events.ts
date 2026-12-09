import { type ProfileQuestion } from "@zoonk/db/enums";
import { type BuddyKind } from "@zoonk/utils/buddy";
import { type LessonScreenSuggestion } from "../lesson-questions/contract";
import { type MissionKind } from "../sessions/missions/catalog";
import { type OnboardingProgress } from "./onboarding-progress";
import { type AnalyticsGoalKind, type SharedEventProperties } from "./shared-properties";
import { type TestEvents } from "./test-event-catalog";

/** Vercel Web Analytics rejects nested property values. */
type EventPropertyValue = boolean | number | string | null | undefined;
type NoProperties = Record<string, never>;

/** Event properties must not reuse shared property names: they would overwrite them. */
type EventCatalog<
  Catalog extends Record<
    string,
    Record<string, EventPropertyValue> & Partial<Record<keyof SharedEventProperties, never>>
  >,
> = Catalog;

type PublicPageKind = "chapter" | "course" | "feature" | "lesson" | "solution";
type StudyBlockKind = "checkpoint" | "learn" | "practice" | "produce" | "review";
type MasteryState = "learning" | "mastered" | "new" | "solid";
type MistakeCause = "gap" | "guess" | "misread" | "time" | "trap";
type MemoryCategory = "background" | "context" | "goals" | "learning" | "preferences" | "routine";
type InsightKind = "plan_change" | "tip";
type SpokenTakeSurface = "lesson" | "replay" | "review";
type ConversationKind = "checkpoint" | "exam_speaking" | "practice" | "speaking_mock";

type CallEndReason =
  | "done"
  | "dropped"
  | "failed"
  | "goodbye"
  | "hard_stop"
  | "learner_ended"
  | "quiet"
  | "time";
export type WarmUpSurface = "lessonWait" | "placementWait" | "planWait";

/** Keep these property names so existing lesson dashboards continue to work. */
type LessonEventProperties = { goal_id: string | null; lessonKind: string; lesson_id: string };

type ArrivalEvents = {
  "Guest Lesson Started": { lesson_id: string };
  "Home Viewed": NoProperties;
  "Hook Answered": { lesson_id: string };
  "Plan Link Opened": { plan_id: string };
  "Public Page Viewed": { content_id: string; page: PublicPageKind };
};

type OnboardingEvents = {
  "Goal Classified": {
    duration_ms: number;
    result: AnalyticsGoalKind | "declined";
    onboarding_id: string;
    at: number;
  };
  "Goal Typed": { has_attachment: boolean; attempt_id?: string; submitted_at?: number };
  "Onboarding Progressed": OnboardingProgress;
  "Buddy Chosen": { buddy: BuddyKind; renamed: boolean };
  "Plan Created": {
    estimate_hours: number | null;
    from_plan_link: boolean;
    goal_id: string;
    phases: number;
  };
  /** `position` is the card's place in the deck, from 1. Both carry `goal_kind` as a shared property. */
  "Warm-Up Answered": {
    card_id: string;
    correct: boolean;
    position: number;
    surface: WarmUpSurface;
  };
  "Warm-Up Shown": {
    card_count: number;
    surface: WarmUpSurface;
    goal_id?: string;
    deck_id?: string;
    at?: number;
  };
};

type StudyBlockSkipProperties = {
  block_kind: StudyBlockKind;
  surface: "today" | "nextStop" | "task";
};

type DailyEvents = {
  "Study Block Put Back": StudyBlockSkipProperties;
  "Study Block Skipped": StudyBlockSkipProperties;
  "Block Completed": {
    block_kind: StudyBlockKind;
    position: number;
    seconds: number;
    session_id: string;
  };
  "Session Completed": {
    blocks_completed: number;
    daily_goal_met: boolean;
    minutes: number;
    session_id: string;
  };
  "Session Started": { blocks: number; planned_minutes: number; session_id: string };
  "Today Viewed": NoProperties;
};

type LearningEvents = {
  "Activity Abandoned": {
    lesson_id: string;
    screen: number;
    step_kind: string;
    wrong_in_a_row: number;
  };
  "Activity Used": { lesson_id: string; template: string };
  /** The learner opened Explain under a checked answer. `verdict` is the check's, such as `incorrect`. */
  "Answer Explained": { lesson_id: string; step_kind: string; verdict: string };
  /** Every closed run, replays included; the first finish of a lesson has `first_completion`. */
  "Lesson Completed": LessonEventProperties & {
    /** Questions right on the first answer, out of `questions`. Lessons aim for about nine in ten. */
    correct: number;
    first_completion: boolean;
    questions: number;
    seconds: number;
  };
  /** A new run: resuming one started in the last half hour doesn't send it again. */
  "Lesson Started": LessonEventProperties & { stepCount: number };
  "Mistake Fixed": { cause: MistakeCause | null; skill_id: string | null };
  "Mistake Practice Finished": { correct: number; questions: number };
  "Mock Exam Completed": {
    correct: number;
    exam_blueprint_id: string | null;
    minutes: number;
    questions: number;
  };
  "Writing Prompt Wait Viewed": { generation_id: string; surface: "practice" | "mock" };
  "Pronunciation Tip Shown": { skill_id: string | null; target_language: string };
  "Say It Answered": {
    assessment_status: "saved" | "noSpeech" | "missedStart" | "slowDown" | "superseded" | "failed";
    session_id: string;
    block_kind: "practice" | "review";
    charged: boolean;
    fallback_reason: "cantTalk" | "helpRefused" | "noMicrophone" | null;
    is_correct: boolean | null;
    mode: "listening" | "spoken";
    source: "due" | "missed";
  };
  /** A spoken take was heard as wrong and held, so the learner can still say they said it right. */
  "Spoken Verdict Wrong": { surface: SpokenTakeSurface; target_language: string };
  /** The learner said a held take was right, so it doesn't count. */
  "Spoken Take Disputed": { surface: SpokenTakeSurface; target_language: string };
  /** The learner sent a disputed take's recording for the team to listen to. */
  "Disputed Recording Sent": { surface: SpokenTakeSurface; target_language: string };
  /**
   * Sent by the app once per connection, best effort, however it ended. A reply gap runs from the
   * learner's microphone going quiet to the next character transcript arriving: a proxy for the
   * wait the learner heard, not audible latency. Gaps after an app cue are left out, and
   * `unanswered_turns` counts the learner turns no character transcript followed.
   */
  "Call Ended": {
    conversation_kind: ConversationKind;
    delegations: number;
    duration_seconds: number;
    learner_turns: number;
    reason: CallEndReason;
    reply_gap_max_ms: number | null;
    reply_gap_median_ms: number | null;
    /** Reply gaps over 3 seconds. */
    slow_replies: number;
    talk_seconds: number;
    unanswered_turns: number;
  };
  "Conversation Finished": {
    conversation_kind: ConversationKind;
    objectives: number;
    objectives_met: number;
    spoken_seconds: number;
    target_language: string;
  };
  "Mistake Pattern Found": { pattern_kind: "pattern" | "typos"; target_language: string };
  "Mistake Pattern Practiced": { correct: number; questions: number };
  "Review Completed": {
    days_after_due: number;
    days_since_last_review: number;
    is_correct: boolean;
    skill_id: string;
  };
  "Skill Level Changed": { from_state: MasteryState; skill_id: string; to_state: MasteryState };
  /** `score` is the percent of answers right. */
  "Test-out Taken": { chapter_id: string; passed: boolean; score: number };
  "Tutor Asked":
    | { chapter_id: string; scope: "chapter" }
    | { goal_id: string; scope: "plan" }
    | { goal_id: string; scope: "subject"; subject_key: string }
    | { item_id: string; scope: "item" }
    | {
        lesson_id: string;
        scope: "answer" | "lesson" | "screen";
        /** The chip or button the learner tapped; null for a typed question. */
        suggestion: LessonScreenSuggestion | null;
      }
    | { mock_id: string; scope: "mock" }
    | { call_id: string; call_kind: ConversationKind; scope: "call" }
    | { scope: "material" };
};

type MemoryEvents = {
  "Insight Shown": { insight: InsightKind };
  "Insight Undone": { insight: InsightKind };
  "Memory Updated": {
    category: MemoryCategory;
    change: "added" | "deleted" | "updated";
    origin: "noticed" | "said";
  };
};

type MechanicsEvents = {
  "Big Challenge Finished": { correct: number; questions: number };
  "Boss Finished": { boss: "final" | "language" | "phase"; passed: boolean };
  "Capsule Opened": { days_since_sealed: number; lesson_id: string | null };
  "Ceremony Shown": { ceremony: "belt" | "buddy_stage" | "glasses" };
  "Hyperdrive Reached": { multiplier: number };
  "Logbook Viewed": NoProperties;
  "Milestone Earned": { key: string; milestone: "badge" | "belt" | "glasses" | "buddy_stage" };
  "Mission Completed": { full_meal: boolean; mission: MissionKind | "new" };
  /**
   * One per screen of the story after a task, the first time it's drawn: an earned beat, Up next
   * (`next`) or the day's end. `length` counts the story's screens and `position` starts at 1.
   */
  "Story Screen Shown": {
    length: number;
    position: number;
    screen:
      | "certificate"
      | "chapter"
      | "dayDone"
      | "dayGoal"
      | "dayStopped"
      | "dayTomorrow"
      | "done"
      | "duelOutcome"
      | "energy"
      | "level"
      | "milestone"
      | "missions"
      | "next";
  };
  "Weekly Trickster Finished": { correct: number; passed: boolean; questions: number };
};

type SettingsEvents = { "Memory Turned Off": NoProperties; "Plan Edited": { change_kind: string } };

type AccountEvents = {
  "Sign In Completed": NoProperties;
  "Sign In Method Chosen": { method: "apple" | "google" | "otp" };
  "Sign Up Completed": { from_guest: boolean };
  "Subscription Canceled": { plan: string };
  "Subscription Checkout Started": { billingPeriod: "monthly" | "yearly"; plan: string };
  "Subscription Conversion": { plan: string };
  "Subscription Gate Shown": NoProperties;
};

type QualityEvents = {
  "Content Reported": { content_id: string; content_kind: string; reason: string };
  "Feedback Sent": { content_kind: string | null };
  "Writing Prompt Wait Shown": { block_id: string; run_id: string };
  "Generation Failed": { content_kind: string; model: string | null; task: string };
  "Generation Waited": {
    content_kind: string;
    milliseconds: number;
    attempt_id?: string;
    goal_id?: string | null;
    onboarding_id?: string;
    surface?: string;
    started_at?: number;
    ended_at?: number;
  };
};

type OutcomeEvents = {
  "Can-do Reached": { can_dos: number; chapter_id: string };
  "Exam Result Reported": {
    exam_blueprint_id: string | null;
    passed: boolean | null;
    score: number | null;
  };
  "Goal Reached": { days: number; goal_id: string };
};

type AnalyticsEvents = EventCatalog<
  ArrivalEvents &
    OnboardingEvents &
    DailyEvents &
    LearningEvents &
    MemoryEvents &
    MechanicsEvents &
    SettingsEvents &
    AccountEvents &
    QualityEvents &
    OutcomeEvents &
    TestEvents
>;

export type TrackOptions = {
  /** Sends it right away instead of in the next batch, for an event sent as the page closes. */
  instant?: boolean;
};

export type AnalyticsEvent = {
  [Name in keyof AnalyticsEvents]: AnalyticsEvents[Name] extends NoProperties
    ? { name: Name; properties?: undefined }
    : { name: Name; properties: AnalyticsEvents[Name] };
}[keyof AnalyticsEvents];

type ProfileQuestionProperties = { from: "onboarding" | "settings" } & (
  | { question: "conditions" }
  | { question: "learningSupport" | "addressForm"; outcome: "answered" | "declined" | "skipped" }
  | ({ outcome: "answered" | "declined" | "skipped"; picks: number; typedText: boolean } & (
      | { question: "work" }
      | {
          question: Exclude<
            ProfileQuestion,
            "work" | "conditions" | "learningSupport" | "addressForm"
          >;
          options: string[];
        }
    ))
);

export type ServerAnalyticsEvent =
  | AnalyticsEvent
  | { name: "Profile Question Saved"; properties: ProfileQuestionProperties }
  | { name: "Profile Questions Skipped"; properties: { remaining: number } };

export type TrackEvent = (event: AnalyticsEvent, options?: TrackOptions) => void;

export const INSIGHT_EVENT_KINDS = { planChange: "plan_change", tip: "tip" } as const;

/** A call's kind as its events name it. */
export const CONVERSATION_EVENT_KINDS = {
  checkpoint: "checkpoint",
  examSpeaking: "exam_speaking",
  practice: "practice",
  speakingMock: "speaking_mock",
} as const satisfies Record<string, ConversationKind>;
