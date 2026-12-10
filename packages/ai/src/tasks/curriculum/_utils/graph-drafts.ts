import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type ExamOutline } from "../exam-outline";
import { type SkillGraphParams } from "../skill-graph-calls";
import { type BoundedPathParams, getGraphCourseLevel } from "./bounded-path";
import { type LibrarySkill, applyLibraryReuse } from "./library-skills";
import { type RawSkillGraph, type SkillGraph, normalizeSkillGraph } from "./normalize-skill-graph";
import { type SkillGraphProblem, findSkillGraphProblems } from "./skill-graph-checks";
import { writesExamExtras } from "./skill-graph-extras";
import { getSectionCall, joinSections } from "./skill-graph-sections";

type DraftParams = BoundedPathParams &
  Pick<SkillGraphParams, "courseLevel"> & {
    examBlueprint?: ExamOutline;
    lessonBudget?: number | null;
  };

/**
 * Normalization repairs these, but evals still report them as the model's flaws. A name or title is
 * plain text, so what Markdown normalization leaves (a tag like `<p>`) shows as written.
 */
const REPAIRED_CODES: ReadonlySet<SkillGraphProblem["code"]> = new Set([
  "cycle",
  "emDash",
  "markdown",
  "nearDuplicate",
  "orphanSupport",
]);

/** The graph is never failed for what code repaired (`repaired`), but evals report it. */
export function normalizeDraft({ params, raw }: { params: DraftParams; raw: RawSkillGraph }) {
  const repaired = findSkillGraphProblems({ exam: false, phases: raw.phases, skills: raw.skills });

  const skills = writesExamExtras(params) ? raw.skills : raw.skills.filter((skill) => !skill.extra);

  return {
    data: normalizeSkillGraph({ ...raw, skills }, params.examBlueprint, params.lessonBudget),
    repaired: repaired.filter((problem) => REPAIRED_CODES.has(problem.code)),
  };
}

type GraphDraft = ReturnType<typeof normalizeDraft>;

/**
 * Targets the prompt sets, not worth a new draft: how deep or textbook-ordered prerequisites run, a
 * skill beyond the notice ranked before the notice's (the planner ranks it after), and one phase's
 * name would each cost a whole new graph. Evals still count them.
 */
const KEPT_CODES: ReadonlySet<SkillGraphProblem["code"]> = new Set([
  "deepChain",
  "offNoticeFirst",
  "repeatedPhaseName",
  "textbookChain",
]);

export function findRedraftProblems({
  data,
  params,
}: {
  data: SkillGraph;
  params: DraftParams;
}): SkillGraphProblem[] {
  return findSkillGraphProblems({
    courseLevel: getGraphCourseLevel(params),
    exam: params.goalKind === "exam",
    phases: data.phases,
    skills: data.skills,
  }).filter((problem) => !KEPT_CODES.has(problem.code) && !REPAIRED_CODES.has(problem.code));
}

type GraphFrame = Pick<RawSkillGraph, "courses" | "phases">;

type SkillsCall = { output: { skills: RawSkillGraph["skills"] } };

function joinDraft({
  frame,
  library,
  params,
  written,
}: {
  frame: GraphFrame;
  library: readonly LibrarySkill[];
  params: DraftParams;
  written: readonly SkillsCall[];
}): GraphDraft {
  const raw: RawSkillGraph = {
    courses: frame.courses,
    phases: frame.phases,
    skills: applyLibraryReuse({
      library,
      skills: joinSections(written.map((call) => call.output.skills)),
    }),
  };

  return normalizeDraft({ params, raw });
}

/**
 * Only flawed sections are written again, once, since one subject's call costs a fraction of the
 * graph. A new call is kept only when the graph has fewer problems with it.
 */
export async function redraftFlawedSections<TCall extends SkillsCall>({
  frame,
  library = [],
  params,
  rewrite,
  written,
}: {
  frame: GraphFrame;
  library?: readonly LibrarySkill[];
  params: DraftParams;
  rewrite: (index: number) => Promise<TCall>;
  written: readonly TCall[];
}): Promise<GraphDraft & { rewrites: TCall[] }> {
  const first = joinDraft({ frame, library, params, written });
  const count = ({ data }: GraphDraft) => findRedraftProblems({ data, params }).length;

  const flawed = new Set(
    findRedraftProblems({ data: first.data, params }).flatMap((problem) =>
      problem.keys.flatMap((key) => getSectionCall(key) ?? []),
    ),
  );

  const rewrites = await Promise.all(
    [...flawed].map(async (index) => {
      const { data, error } = await safeAsync(() => rewrite(index));

      if (error) {
        logWarning("Rewriting a graph section failed; keeping its first draft", error.name);
      }

      return { call: data, index };
    }),
  );

  const kept = rewrites.reduce(
    (best, { call, index }) => {
      const swapped = call ? best.written.with(index, call) : best.written;
      const draft = joinDraft({ frame, library, params, written: swapped });

      return count(draft) < count(best.draft) ? { draft, written: swapped } : best;
    },
    { draft: first, written },
  );

  return { ...kept.draft, rewrites: rewrites.flatMap(({ call }) => call ?? []) };
}
