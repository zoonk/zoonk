import { type SpeakingExam } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { type CefrLevel } from "@zoonk/utils/cefr";
import {
  type SpeakingCriterionView,
  type SpeakingSectionView,
  type SpeakingTaskView,
} from "./speaking-contract";

type SpeakingCue = { atSeconds: number; say: string };

/** What a task asks the candidate to do, whatever the paper calls it, so every exam's task reads alike. */
type SpeakingActivity =
  | "argueView"
  | "collaborative"
  | "conversation"
  | "debate"
  | "describePhoto"
  | "describePhotoAndTalk"
  | "discussion"
  | "exchangeInformation"
  | "headlines"
  | "imaginePhoto"
  | "interview"
  | "interviewOnTalk"
  | "interviewOnTopic"
  | "introduceYourself"
  | "makeRequests"
  | "monologue"
  | "monologueAndDiscussion"
  | "negotiate"
  | "planTogether"
  | "pointOfView"
  | "presentDocument"
  | "presentTopic"
  | "questionsAboutYou"
  | "rolePlay"
  | "shortPresentation"
  | "surveyOpinion"
  | "talk"
  | "talkAboutTopic"
  | "talkAboutYourself"
  | "talkWithExaminer"
  | "weighProposals";

export type SpeakingTaskFormat = {
  activity: SpeakingActivity;
  key: string;
  name: string;
  role: SpeakingTaskView["role"];
  mode: SpeakingTaskView["mode"];
  minutes: { max: number; min: number };
  prepMinutes: number;
  options: number;
  stimulus: SpeakingTaskView["stimulus"];
  brief: string;
  cues: readonly SpeakingCue[];
  continues?: string;
};

export type SpeakingCriterionFormat = {
  key: string;
  name: string;
  scope: "task" | "test";
  maxBand: number;
  halfBands: boolean;
  levelBand: number | null;
  display: SpeakingCriterionView["display"];
  sound: boolean;
  voiceOnly: boolean;
  interactive?: boolean;
};

type CriterionFields = Pick<SpeakingCriterionFormat, "key" | "name"> &
  Partial<Omit<SpeakingCriterionFormat, "key" | "name">>;

export function speakingCriteria(
  scale: Pick<SpeakingCriterionFormat, "display" | "halfBands" | "levelBand" | "maxBand" | "scope">,
) {
  return ({
    sound = false,
    voiceOnly = sound,
    ...fields
  }: CriterionFields): SpeakingCriterionFormat => ({ ...scale, ...fields, sound, voiceOnly });
}

export type SpeakingScoreRow = {
  criterion: string;
  task: string | null;
  points: readonly number[];
};

export type SpeakingFormat = {
  exam: SpeakingExam;
  level: CefrLevel;
  title: string;
  paper: string;
  minutes: { max: number; min: number };
  prepMinutes: number;
  prepTasks: readonly string[];
  tasks: readonly SpeakingTaskFormat[];
  criteria: readonly SpeakingCriterionFormat[];
  rows: readonly SpeakingScoreRow[];
  total: number;
  pass: SpeakingSectionView["pass"];
  source: string;
};

export function evenPoints({ max, maxBand }: { max: number; maxBand: number }): number[] {
  return Array.from({ length: maxBand + 1 }, (_, band) => (band * max) / maxBand);
}

type TaskDefaults = "cues" | "options" | "prepMinutes";

export function speakingTask(
  task: Omit<SpeakingTaskFormat, TaskDefaults> & Partial<Pick<SpeakingTaskFormat, TaskDefaults>>,
): SpeakingTaskFormat {
  return { cues: [], options: 1, prepMinutes: 0, ...task };
}
