import "server-only";
import { decideBoolean } from "../../evaluate/decisions";
import { type EvaluationRunDetails, evaluateQuestions } from "../../evaluate/evaluate-questions";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import chapterLessonRules from "./library-identity-chapter-lesson.prompt.md";
import courseItemRules from "./library-identity-course-items.prompt.md";
import courseRules from "./library-identity-course.prompt.md";
import basePrompt from "./library-identity-decision.prompt.md";
import mindMapRules from "./library-identity-mind-map.prompt.md";
import problemRules from "./library-identity-problem.prompt.md";
import researchSourceRules from "./library-identity-research-source.prompt.md";
import skillRules from "./library-identity-skill.prompt.md";
import sourceRules from "./library-identity-source.prompt.md";
import {
  type LibraryIdentityCandidate,
  type LibraryIdentityKind,
  type LibraryIdentitySubject,
  formatIdentityItem,
  formatIdentitySubject,
} from "./library-identity-subject";

/** The cutoff from the `library-identity-decision` eval's probabilities. */
export const LIBRARY_IDENTITY_MIN_PROBABILITY = 0.6;

/**
 * On 48 cases × 3 runs (11 Dec 2026), Decider V1.3 and Elephant got 141 of 144 (EN 63/63, PT 78/81)
 * at $0.0655 and $0.1177 per 1k decisions, Jev 140 at $0.1476 and Decider Flash V1.3 138. Each
 * missed reuse writes content the Library already has.
 */
const EVALUATION_MODEL = "perplexity/pplx-decider-v1.3";
const FALLBACK_EVALUATION_MODEL = "baseten/elephant-1";

const REUSE_CRITERIA: Readonly<Record<LibraryIdentityKind, { false: string; true: string }>> = {
  chapter: {
    false:
      "It covers other, broader or narrower objectives, a different level or language, or only belongs to courses on another subject.",
    true: "The candidate chapter covers the requested objectives at the requested level for this goal, in a course on the requested course's subject.",
  },
  course: {
    false: "It is a broader, narrower or neighboring subject, or a different language.",
    true: "The candidate course is the same subject as the requested course, only named differently.",
  },
  lesson: {
    false:
      "It teaches other, broader or narrower skills, a different level or language, or only belongs to courses on another subject.",
    true: "The candidate lesson teaches the requested skills at the requested level for this goal, in a course on the requested course's subject.",
  },
  mindMap: {
    false:
      "It maps a broader, narrower or neighboring topic, another meaning of the words, or another audience, exam or level than the request names.",
    true: "The candidate maps the requested topic as a whole, for the audience, exam or level the request names, only titled differently.",
  },
  problem: {
    false:
      "It is another need: a broader or narrower one, a neighboring one with the same product, or the same words about another cause, device or situation that needs other steps.",
    true: "The same steps solve both: a customer who asked for the requested need gets what they asked for from the candidate's path, whatever words each uses.",
  },
  researchSource: {
    false:
      "It is about a neighboring topic, another country or version, or it is a summary, a seller's page or a forum instead of an official document.",
    true: "The candidate is a current official document of the requested kind about exactly the requested topic.",
  },
  skill: {
    false:
      "It is a different action, a broader or narrower ability, only on the same topic, or only belongs to courses on another subject.",
    true: "The candidate skill is the same thing a learner can do, only worded differently, in a course on the requested course's subject when one is named.",
  },
  source: {
    false: "It is a different document, edition or year, or a summary of the document.",
    true: "The candidate is the same document, edition and publisher as the requested source.",
  },
};

const DECISION_PROMPTS: Readonly<Record<LibraryIdentityKind, string>> = {
  chapter: [basePrompt, courseItemRules, chapterLessonRules].join("\n"),
  course: [basePrompt, courseRules].join("\n"),
  lesson: [basePrompt, courseItemRules, chapterLessonRules].join("\n"),
  mindMap: [basePrompt, mindMapRules].join("\n"),
  problem: [basePrompt, problemRules].join("\n"),
  researchSource: [basePrompt, researchSourceRules].join("\n"),
  skill: [basePrompt, courseItemRules, skillRules].join("\n"),
  source: [basePrompt, sourceRules].join("\n"),
};

export type LibraryIdentityVerdict = {
  id: string;
  probability: number;
  /** The fallback when Jev failed. */
  model: string;
};

function toCandidateField(position: number): string {
  return `CANDIDATE_${position + 1}`;
}

/** Each question names its candidate, since the state holds every candidate of the request. */
export function getLibraryIdentityQuestion({
  kind,
  position,
}: {
  kind: LibraryIdentityKind;
  position: number;
}) {
  return {
    criteria: REUSE_CRITERIA[kind],
    instructions: `${DECISION_PROMPTS[kind]}\nThis question is about ${toCandidateField(position)} only.`,
    type: "boolean",
  } as const;
}

/**
 * One call per request, not per candidate, keeps a big plan's verdicts under the gateway's request
 * limit (an exam's outlines asked for 14,000 in eight minutes, over the 3,000 a minute allowed).
 * Both sides are delimited data, so a line claiming "same lesson" can't move a verdict.
 */
export async function evaluateLibraryIdentityCandidates({
  analytics,
  candidates,
  fallbackModel = FALLBACK_EVALUATION_MODEL,
  model = EVALUATION_MODEL,
  subject,
}: {
  analytics?: AiGenerationContext;
  candidates: readonly LibraryIdentityCandidate[];
  fallbackModel?: string;
  model?: string;
  subject: LibraryIdentitySubject;
}): Promise<EvaluationRunDetails & { probabilities: number[] }> {
  const fields: Record<string, string> = Object.fromEntries(
    candidates.map((candidate, position) => [
      toCandidateField(position),
      formatIdentityItem(candidate.item),
    ]),
  );

  const questions = Object.fromEntries(
    candidates.map((_, position) => [
      toCandidateField(position),
      getLibraryIdentityQuestion({ kind: subject.kind, position }),
    ]),
  );

  const { answers, ...run } = await evaluateQuestions({
    analytics,
    fallbackModel,
    input: { REQUEST: formatIdentitySubject(subject), ...fields },
    // Only shared Library items are compared, and the goal is only its shareable part.
    keepInput: true,
    model,
    questions,
    task: "library-identity-decision",
  });

  const probabilities = candidates.map(
    (_, position) => answers[toCandidateField(position)]?.probability ?? 0,
  );

  return { ...run, probabilities };
}

/** `verdicts` keeps each candidate's probability, for callers that reuse every one that fits. */
export async function decideLibraryIdentity({
  analytics,
  candidates,
  subject,
}: {
  analytics?: AiGenerationContext;
  candidates: LibraryIdentityCandidate[];
  subject: LibraryIdentitySubject;
}): Promise<{ match: LibraryIdentityVerdict | null; verdicts: LibraryIdentityVerdict[] }> {
  if (candidates.length === 0) {
    return { match: null, verdicts: [] };
  }

  const run = await evaluateLibraryIdentityCandidates({ analytics, candidates, subject });

  const verdicts = candidates.map((candidate, position) => ({
    id: candidate.id,
    model: run.model,
    probability: run.probabilities[position] ?? 0,
  }));

  const [match] = verdicts
    .filter(({ probability }) =>
      decideBoolean({ probability, threshold: LIBRARY_IDENTITY_MIN_PROBABILITY }),
    )
    .toSorted((first, second) => second.probability - first.probability);

  return { match: match ?? null, verdicts };
}
