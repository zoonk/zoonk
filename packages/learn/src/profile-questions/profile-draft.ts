import { splitProfileFavorites } from "@zoonk/core/profile/questions/profile-favorites";
import {
  type ProfileAnswerInput,
  type ProfileQuestionView,
  profileAnswerInputSchema,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { MAX_PROFILE_JOB_LENGTH } from "@zoonk/core/profile/questions/profile-question-rules";
import { TYPED_SEPARATOR, addTypedTools } from "./typed-tools";

export type ProfileQuestion = ProfileQuestionView["id"];

export type ChipQuestion = "tools" | "watch" | "listen" | "play" | "read" | "activities";

type ProfileStudyDraft = { field: string; subject: string };

export type ProfileDraft = {
  picks: string[];
  /** What's in the text field; on the tools question, what's typed and not added yet. */
  text: string;
  /** The tools question's typed tools, each shown as its own chip. */
  typed: string[];
  studies: ProfileStudyDraft[];
  declined: boolean;
};

const JOB_STATUSES = new Set(["work", "workAndStudy"]);

/**
 * The questions with one pick, which a row declines in Settings, the only way to take a pick back
 * there. A question with several picks declines by saving none, and onboarding's Skip declines any
 * question.
 */
const PICK_ONE: ReadonlySet<ProfileQuestion> = new Set(["work", "addressForm"]);

function emptyProfileDraft(): ProfileDraft {
  return { declined: false, picks: [], studies: [], text: "", typed: [] };
}

export function getProfileJobPrefill(role: string | null): string | null {
  return role?.trim().slice(0, MAX_PROFILE_JOB_LENGTH) || null;
}

export function toProfileDraft(view: ProfileQuestionView): ProfileDraft {
  const studies = view.saved.studies.map((study) => ({
    field: study.field,
    subject: study.subject ?? "",
  }));

  const hasSaved = view.saved.picks.length > 0 || view.saved.text !== "" || studies.length > 0;

  const typed = view.id === "tools" ? splitProfileFavorites(view.saved.text) : [];

  return {
    declined: view.status === "declined" && !hasSaved && PICK_ONE.has(view.id),
    picks: view.saved.picks,
    studies,
    text: view.id === "tools" ? "" : view.saved.text,
    typed,
  };
}

export function toggleProfilePick({
  draft,
  id,
  question,
}: {
  draft: ProfileDraft;
  id: string;
  question: ProfileQuestion;
}): ProfileDraft {
  if (PICK_ONE.has(question)) {
    return { ...draft, declined: false, picks: [id] };
  }

  if (question === "studies") {
    const picked = draft.studies.some((study) => study.field === id);

    return {
      ...draft,
      declined: false,
      studies: picked
        ? draft.studies.filter((study) => study.field !== id)
        : [...draft.studies, { field: id, subject: "" }],
    };
  }

  const picked = draft.picks.includes(id);
  const picks = picked ? draft.picks.filter((pick) => pick !== id) : [...draft.picks, id];

  return { ...draft, declined: false, picks };
}

/** Declining clears the screen; declining again clears it too. */
export function toggleDeclined(draft: ProfileDraft): ProfileDraft {
  return { ...emptyProfileDraft(), declined: !draft.declined };
}

function hasContent({
  draft,
  question,
}: {
  draft: ProfileDraft;
  question: ProfileQuestion;
}): boolean {
  if (draft.declined) {
    return true;
  }

  switch (question) {
    case "studies":
      return draft.studies.length > 0;
    case "work":
    case "conditions":
    case "addressForm":
      return draft.picks.length > 0;
    case "tools":
      return draft.picks.length > 0 || draft.typed.length > 0;
    case "learningSupport":
      return draft.text.trim() !== "";
    case "watch":
    case "listen":
    case "play":
    case "read":
    case "activities":
      return draft.picks.length > 0 || draft.text.trim() !== "";
    default:
      return question satisfies never;
  }
}

function isComplete({ draft, question }: { draft: ProfileDraft; question: ProfileQuestion }) {
  if (question === "studies") {
    return draft.studies.every((study) => study.field !== "other" || study.subject.trim() !== "");
  }

  if (question === "conditions") {
    return !draft.picks.includes("other") || draft.text.trim() !== "";
  }

  // Names that didn't fit stay in the tools field; sending would drop them.
  if (question === "tools") {
    return draft.text.trim() === "";
  }

  return true;
}

/** Where a question is asked: in onboarding, or again from Settings › About you. */
export type ProfileQuestionPlace = "onboarding" | "settings";

function canSendProfileDraft({
  draft,
  from,
  question,
  savedStatus,
}: {
  draft: ProfileDraft;
  from: ProfileQuestionPlace;
  question: ProfileQuestion;
  savedStatus?: ProfileQuestionView["status"];
}): boolean {
  if (!isComplete({ draft, question })) {
    return false;
  }

  return (from === "settings" && savedStatus === "answered") || hasContent({ draft, question });
}

function toAnswer({
  draft,
  question,
}: {
  draft: ProfileDraft;
  question: ProfileQuestion;
}): Record<string, unknown> {
  const text = draft.text.trim();

  switch (question) {
    case "work": {
      const status = draft.picks[0] ?? null;
      return { job: status && JOB_STATUSES.has(status) ? text || null : null, status };
    }
    case "studies":
      return {
        studies: draft.studies.map((study) => ({
          field: study.field,
          subject: study.subject.trim() || null,
        })),
      };
    case "conditions":
      return {
        conditions: draft.picks.map((condition) => ({
          condition,
          note: condition === "other" ? text || null : null,
        })),
        consented: true,
      };
    case "addressForm":
      return { form: draft.picks[0] ?? null };
    case "learningSupport":
      return { text: text || null };
    case "tools":
      return { favorites: draft.typed.join(TYPED_SEPARATOR), picks: draft.picks };
    case "watch":
    case "listen":
    case "play":
    case "read":
    case "activities":
      return { favorites: text, picks: draft.picks };
    default:
      return question satisfies never;
  }
}

/** What onboarding's Skip saves: the question is declined, so the next goal doesn't ask it again. */
export function declineProfileQuestion(question: ProfileQuestion): ProfileAnswerInput {
  return profileAnswerInputSchema.parse({ answer: { declined: true }, question });
}

/** An empty or declined screen declines. */
function toProfileAnswer({
  draft,
  question,
}: {
  draft: ProfileDraft;
  question: ProfileQuestion;
}): ProfileAnswerInput | null {
  const declined = !hasContent({ draft, question }) || draft.declined;
  const answer = declined ? { declined: true } : toAnswer({ draft, question });

  const parsed = profileAnswerInputSchema.safeParse({ answer, question });
  return parsed.success ? parsed.data : null;
}

/** The draft a screen sends: text left in the tools field counts as added, so it's never lost. */
export function toSentDraft({
  draft,
  question,
}: {
  draft: ProfileDraft;
  question: ProfileQuestionView;
}): ProfileDraft {
  return question.id === "tools" ? addTypedTools({ draft, options: question.options }) : draft;
}

/** What a screen's Continue or Save sends, or null while it can't send. */
export function toProfileInput({
  draft,
  from,
  question,
}: {
  draft: ProfileDraft;
  from: ProfileQuestionPlace;
  question: ProfileQuestionView;
}): ProfileAnswerInput | null {
  const sent = toSentDraft({ draft, question });

  return canSendProfileDraft({
    draft: sent,
    from,
    question: question.id,
    savedStatus: question.status,
  })
    ? toProfileAnswer({ draft: sent, question: question.id })
    : null;
}
