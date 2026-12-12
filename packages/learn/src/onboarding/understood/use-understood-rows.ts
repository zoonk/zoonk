"use client";

import { type TargetCutoff } from "@zoonk/core/exams/cutoffs/target-cutoff-contract";
import { type GoalDraft } from "@zoonk/core/goals/goal-contract";
import {
  type LanguageAimChoice,
  type LanguageAimView,
  isLanguageReason,
} from "@zoonk/core/language/aims/language-aims";
import {
  type OnboardingExamDate,
  type UnderstoodGoalView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { type LanguageFocus } from "@zoonk/utils/language-focus";
import { type RegionChoice } from "@zoonk/utils/language-regions";
import { getLanguageName } from "@zoonk/utils/languages";
import { type ReadingScript, type ScriptChoice } from "@zoonk/utils/reading-script";
import { useExtracted } from "next-intl";
import { useAppLocale } from "../../_utils/locale";
import { type SuggestedCountry } from "../../country/country-choice";
import { useCutoffWords } from "../../exam/target-cutoff";
import { useAimWords } from "../../language-aim/use-aim-words";
import { useReasonCopy } from "../../language-aim/use-reason-copy";
import {
  findTaughtRegion,
  useVarietyName,
  useVarietyNote,
} from "../../language-variety/use-variety-words";
import { isSaidInTitle } from "./said-in-title";
import { useDateRow } from "./understood-date-row";
import { useContentCountryRow } from "./use-content-country-row";
import { useFocusRow } from "./use-focus-row";
import { useScriptRow } from "./use-script-row";

export type EditableField =
  | { kind: "aim"; key: "targetScore" }
  | { kind: "contentCountry"; key: "contentCountry" }
  | { kind: "country"; key: "targetRegion" }
  | { kind: "script"; key: "readingScript" }
  | { kind: "date"; key: "targetDate" }
  | { kind: "focus"; key: "languageFocus" }
  | {
      kind: "text";
      key: "institution" | "reason" | "role" | "targetCourse" | "targetPosition" | "targetScore";
    }
  | { kind: "text"; key: "displayName" };

export type UnderstoodRow = {
  /** For an `aim` row, the aims it can change to. */
  aimChoices?: readonly LanguageAimChoice[];
  badge?: string;
  choiceDates?: string[];
  /** For a `contentCountry` row, the country and the ones its picker suggests first. */
  contentCountry?: { code: string; language: string; suggested: readonly SuggestedCountry[] };
  focus?: { callsRequirePlus: boolean; value: LanguageFocus };
  /** For a `country` row, the language and the countries it can change to. */
  country?: { choices: readonly RegionChoice[]; language: string };
  /** For a `script` row, the language and the scripts it can be read in. */
  script?: { choices: readonly ScriptChoice[]; language: string };
  editable?: EditableField;
  editDefault?: string;
  editLabel?: string;
  id: string;
  label: string;
  note?: string;
  warning?: boolean;
  source?: { title: string | null; url: string } | null;
  suggestedDate?: string;
  value: string;
};

export type GoalFacts = Pick<GoalDraft, "kind" | "language" | "displayName"> & {
  readingScript?: ReadingScript | null;
  details?: Record<string, unknown> | null;
  targetLanguage?: string | null;
  targetRegion?: string | null;
};

function readText(details: GoalFacts["details"], key: string): string | null {
  const value = details?.[key];
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * A country the learner asked for shows with the language, even when the title names it: the row
 * says where lessons differ and is where the country changes. `countryAsked` keeps that row after
 * the learner clears the country, so they can put it back. `scriptChoices` adds the script the
 * learner named, when they named one.
 */
export function useLanguageRows() {
  const t = useExtracted();
  const locale = useAppLocale();
  const varietyName = useVarietyName();
  const varietyNote = useVarietyNote();
  const scriptRow = useScriptRow();

  return ({
    countryAsked = false,
    draft,
    regionChoices,
    scriptChoices = [],
  }: {
    countryAsked?: boolean;
    draft: GoalFacts;
    regionChoices: readonly RegionChoice[];
    scriptChoices?: readonly ScriptChoice[];
  }): UnderstoodRow[] => {
    if (draft.kind !== "language" || !draft.targetLanguage) {
      return [];
    }

    const nativeLanguage = readText(draft.details, "nativeLanguage") ?? draft.language;
    const { targetLanguage } = draft;
    const region = draft.targetRegion ?? null;
    const language = getLanguageName({ targetLanguage, userLanguage: locale });
    const hasCountryRow = regionChoices.length > 0 && (Boolean(region) || countryAsked);

    const rows: (UnderstoodRow | false)[] = [
      (hasCountryRow || !isSaidInTitle({ title: draft.displayName ?? "", value: language })) && {
        ...(hasCountryRow && {
          country: { choices: regionChoices, language: targetLanguage },
          editLabel: t("Country"),
          editable: { key: "targetRegion", kind: "country" },
        }),
        id: "targetLanguage",
        label: t({
          description: "[language-label] Label for the language the learner wants to study.",
          message: "Language",
        }),
        note:
          varietyNote({
            language: targetLanguage,
            region,
            taughtRegion: findTaughtRegion(regionChoices),
          }) ?? undefined,
        value: region ? varietyName({ language: targetLanguage, region }) : language,
      },
      scriptRow({ choices: scriptChoices, draft, language: targetLanguage }),
      {
        id: "nativeLanguage",
        label: t("You speak"),
        value: getLanguageName({ targetLanguage: nativeLanguage, userLanguage: locale }),
      },
    ];

    return rows.filter((row) => row !== false);
  };
}

function useCutoffRow() {
  const t = useExtracted();
  const words = useCutoffWords();

  return (cutoff: TargetCutoff | null): UnderstoodRow | null =>
    cutoff && {
      id: "cutoff",
      label: t("Last cut-off"),
      note: words.detail(cutoff),
      // Named by its site: a search's page titles are often file names ("Notas-minimas.pdf").
      source: { title: null, url: cutoff.source.url },
      value: words.score(cutoff),
    };
}

/** A language goal's aim changes by its choices, never as free text, which would stop sizing it. */
function useTargetRow() {
  const t = useExtracted();
  const words = useAimWords();

  return function toTargetRow({
    languageAim,
    target,
  }: {
    languageAim: LanguageAimView | null;
    target: string | null;
  }): UnderstoodRow | null {
    if (languageAim?.aim) {
      return {
        aimChoices: languageAim.choices,
        editable: { key: "targetScore", kind: "aim" },
        id: "targetScore",
        label: words.title(languageAim.targetLanguage),
        note: words.label(languageAim.aim) ?? undefined,
        value: languageAim.label ?? languageAim.aim,
      };
    }

    return target && !languageAim
      ? {
          editable: { key: "targetScore", kind: "text" },
          id: "targetScore",
          label: t("Target score"),
          value: target,
        }
      : null;
  };
}

export function useDetailRows() {
  const t = useExtracted();
  const cutoffRow = useCutoffRow();
  const reasonCopy = useReasonCopy();
  const targetRow = useTargetRow();

  return (
    draft: GoalFacts,
    cutoff: TargetCutoff | null,
    languageAim: LanguageAimView | null = null,
  ): UnderstoodRow[] => {
    const unsaid = (key: string) => {
      const value = readText(draft.details, key);
      return value && !isSaidInTitle({ title: draft.displayName ?? "", value }) ? value : null;
    };

    const course = unsaid("targetCourse");
    const institution = unsaid("institution");
    const target = unsaid("targetScore");
    const position = unsaid("targetPosition");
    const reason = unsaid("reason");
    const role = unsaid("role");
    const isCareerChange = draft.details?.purpose === "careerChange";

    const rows: (UnderstoodRow | false)[] = [
      Boolean(course) && {
        editable: { key: "targetCourse", kind: "text" },
        id: "targetCourse",
        label: t("Course"),
        // A label, not "at {institution}": the preposition's article depends on the name ("na USP").
        note: institution ? t("Where: {institution}", { institution }) : undefined,
        value: course ?? "",
      },
      !course &&
        Boolean(institution) && {
          editable: { key: "institution", kind: "text" },
          id: "institution",
          label: t("Where"),
          value: institution ?? "",
        },
      Boolean(position) && {
        editable: { key: "targetPosition", kind: "text" },
        id: "targetPosition",
        label: isCareerChange ? t("The role you want") : t("Position"),
        value: position ?? "",
      },
      targetRow({ languageAim, target }) ?? false,
      cutoffRow(cutoff) ?? false,
      Boolean(reason) && {
        editable: { key: "reason", kind: "text" },
        id: "reason",
        label: t("Reason"),
        value: isLanguageReason(reason) ? reasonCopy({ aim: null, reason }).label : (reason ?? ""),
      },
      Boolean(role) && {
        editable: { key: "role", kind: "text" },
        id: "role",
        label: isCareerChange ? t("What you do now") : t("Your role"),
        value: role ?? "",
      },
    ];

    return rows.filter((row) => row !== false);
  };
}

export function useUnderstoodRows(timeZone: string) {
  const t = useExtracted();
  const locale = useAppLocale();
  const dateRow = useDateRow(timeZone);
  const languageRows = useLanguageRows();
  const detailRows = useDetailRows();
  const contentCountryRow = useContentCountryRow();
  const focusRow = useFocusRow();

  return ({
    contentCountry,
    countryAsked,
    cutoff,
    draft,
    examDates,
    focus = null,
    languageAim,
    regionChoices,
    scriptChoices,
    suggested,
  }: Pick<UnderstoodGoalView, "contentCountry" | "scriptChoices" | "suggested"> & {
    countryAsked?: boolean;
    cutoff: TargetCutoff | null;
    draft: GoalDraft;
    examDates: OnboardingExamDate[];
    focus?: { callsRequirePlus: boolean; value: LanguageFocus } | null;
    languageAim: LanguageAimView | null;
    regionChoices: readonly RegionChoice[];
  }): UnderstoodRow[] => {
    const levelNote = readText(draft.details, "levelNote");
    const subjects = draft.details?.examSubjects;

    const names =
      draft.kind === "exam" && Array.isArray(subjects)
        ? subjects.filter(
            (subject): subject is string => typeof subject === "string" && Boolean(subject.trim()),
          )
        : [];

    const rows: (UnderstoodRow | null | false)[] = [
      {
        editable: { key: "displayName", kind: "text" },
        id: "displayName",
        label: t("Goal"),
        value: draft.displayName ?? "",
      },
      names.some((value) => !isSaidInTitle({ title: draft.displayName ?? "", value })) && {
        id: "examSubjects",
        label: t("Subjects"),
        value: new Intl.ListFormat(locale, { type: "unit" }).format(names),
      },
      dateRow({ draft, examDates }),
      ...languageRows({ countryAsked, draft, regionChoices, scriptChoices }),
      contentCountryRow({ contentCountry, language: draft.language, suggested }),
      ...detailRows(draft, cutoff, languageAim),
      focusRow(focus),
      Boolean(levelNote) && {
        badge: t("you said"),
        id: "level",
        label: t({
          description:
            'Row with what the learner said they already know about their goal\'s subject, such as "I know a few things".',
          message: "What you know",
        }),
        value: levelNote ?? "",
      },
    ];

    return rows.filter((row): row is UnderstoodRow => Boolean(row));
  };
}
