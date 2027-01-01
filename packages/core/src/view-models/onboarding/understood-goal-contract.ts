import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { type ScriptChoice } from "@zoonk/utils/reading-script";
import { type NamedOpening } from "../../brands/openings/contract";
import { type TargetCutoff } from "../../exams/cutoffs/target-cutoff-contract";
import { type GoalContentCountry, type SuggestedCountry } from "../../goals/country-contract";
import { type GoalBreadth } from "../../goals/goal-breadth";
import { type GoalDraft } from "../../goals/goal-contract";
import { type InstrumentChoice } from "../../goals/instrument-choice-contract";
import { type LanguageAimView } from "../../language/aims/language-aims";

export type OnboardingExamDate = {
  date: string;
  /** No notice for that year yet: the day the exam usually falls on, labeled as an estimate. */
  estimated: boolean;
  label: string;
  registrationClosed: boolean;
  /** Dates sharing it are one sitting, sat in one go: the phases of one schedule however far apart. */
  sitting: number;
  /** The page it was read from, so the learner can check it; null for an estimate. */
  source: { title: string | null; url: string } | null;
};

/** Confirmed drafts can create goals; targets remain learner choices rather than promises. */
export type UnderstoodGoalView = {
  /**
   * Learn goals only: a whole subject, or one bounded thing whose plan starts on what it asks. The
   * goal keeps the stored card's reading, never one a client sends.
   */
  breadth?: GoalBreadth;
  subjectIsDiscipline: boolean;
  contentCountry?: GoalContentCountry | null;
  suggested?: SuggestedCountry[];
  countryDependent?: boolean;
  /**
   * An exam the app asks whose it is: the countries its name could belong to, offered first. The
   * goal keeps the stored card's list, never one a client sends.
   */
  examCountries?: string[];
  /** Stored public cutoff only; null when prior research has not found it. */
  cutoff: TargetCutoff | null;
  draft: GoalDraft;
  /** Empty until research has stored notice dates. */
  examDates: OnboardingExamDate[];
  /**
   * The stored exam the words name, whichever of its jobs, phases or papers they want. The goal keeps
   * the stored card's, never one a client sends.
   */
  examId?: string;
  /** The open job the words name, at a company with a page here. Null for any other goal. */
  job: NamedOpening | null;
  /** The instruments a goal to play one can change to; empty for other goals. */
  instrumentChoices: InstrumentChoice[];
  languageAim: LanguageAimView | null;
  /**
   * Language goals not studied for a certificate only: whether the plan leans toward speaking with
   * people. The goal keeps the stored card's value, never one a client sends.
   */
  languageFocus?: LanguageFocus;
  /** The countries a language goal can pick, named in the learner's language; empty for other goals. */
  regionChoices: RegionChoice[];
  /** The scripts a language goal can be read in, named in the learner's language; empty for others. */
  scriptChoices: ScriptChoice[];
};

/**
 * `offersMaterial`: the learner's words name material they have and didn't attach, so they can add
 * it before anything is planned.
 */
export type GoalUnderstandingView =
  | { goals: UnderstoodGoalView[]; offersMaterial?: true; status: "goals" }
  | { question: string; status: "explain" }
  | { instrument: string; instrumentChoices: InstrumentChoice[]; status: "instrument" }
  | { offersMaterial?: true; status: "unclear"; question: string; choices: string[] }
  | { status: "unsafe" };
