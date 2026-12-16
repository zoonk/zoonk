import { type Goal } from "@zoonk/db";
import "server-only";
import { getWrittenTaskOptions } from "../../exams/_utils/written-tasks";
import { listChoiceGroups } from "../../exams/choices/choice-groups";
import {
  type ExamPicks,
  findSubjectAreas,
  listUnchosenSubjects,
} from "../../exams/choices/exam-choices";
import { findExamSkillGraph } from "../../library/curriculum/exam-skill-graph";
import { prunePlanNoticeGraph } from "../../library/curriculum/prune-plan-notice-graph";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import {
  type LearnerExamBlueprint,
  type Wording,
  loadLearnerBlueprint,
  readLearnerExamStructure,
} from "../../library/exams/words/learner-exam";
import { getSkillArea } from "../path/graph-areas";
import {
  addSharedOptionSkills,
  getOptionSkillSubject,
  joinOptionSkills,
  setAsideOptionSkills,
} from "../path/option-skills";
import { type PlanGraph, type PlanGraphSkill, parsePlanGraph } from "../path/plan-state";

function matchOptionAreas({
  graph,
  names,
  structure,
}: {
  graph: PlanGraph;
  names: ReadonlySet<string>;
  structure: ExamStructure;
}) {
  const areas = [...new Set(graph.skills.map((skill) => getSkillArea({ graph, skill })))];
  const sectionNames = new Set(getWrittenTaskOptions(structure).map((task) => task.section));

  return findSubjectAreas({
    areas: areas.filter((area) => !sectionNames.has(area) || names.has(area)),
    names,
    structure,
  });
}

function listTakenOptions({
  structure,
  untaken,
}: {
  structure: ExamStructure;
  untaken: ReadonlySet<string>;
}): Set<string> {
  const options = listChoiceGroups(structure).flatMap((group) => group.options);
  const tied = structure.subjects.filter((subject) => subject.onlyFor);

  return new Set(
    [...options, ...tied].flatMap((subject) => (untaken.has(subject.name) ? [] : [subject.name])),
  );
}

async function addTakenFromSharedGraph({
  graph,
  shared,
  structure,
  taken,
}: {
  graph: PlanGraph;
  shared: PlanGraph;
  structure: ExamStructure;
  taken: ReadonlySet<string>;
}): Promise<PlanGraph> {
  const subjectsByArea = matchOptionAreas({ graph, names: taken, structure });

  const taught = new Set(
    graph.skills.map((skill) => getOptionSkillSubject({ graph, skill, subjectsByArea })),
  );

  const missing = new Set([...taken].filter((name) => !taught.has(name)));

  if (missing.size === 0) {
    return graph;
  }

  const { graph: source } = await prunePlanNoticeGraph({
    graph: shared,
    subjects: structure.subjects,
  });

  const available = joinOptionSkills(source);

  return addSharedOptionSkills({
    areas: missing,
    graph,
    shared: available,
    subjectsByArea: matchOptionAreas({ graph: available, names: missing, structure }),
  });
}

function applySharedSizes(graph: PlanGraph, shared: PlanGraph): PlanGraph {
  const estimates = new Map(
    [...shared.skills, ...(shared.extraSkills ?? [])].map((skill) => [
      skill.skillId,
      skill.domain?.estimate ?? skill.lessons,
    ]),
  );

  const size = <Skill extends PlanGraphSkill>(skill: Skill): Skill => {
    const estimate = estimates.get(skill.skillId);

    if (estimate === undefined) {
      return skill;
    }

    return skill.domain
      ? { ...skill, domain: { ...skill.domain, estimate } }
      : { ...skill, lessons: estimate };
  };

  return {
    ...graph,
    ...(graph.extraSkills && { extraSkills: graph.extraSkills.map(size) }),
    ...(graph.optionSkills && { optionSkills: graph.optionSkills.map(size) }),
    skills: graph.skills.map(size),
  };
}

type OptionGoal = Pick<Goal, "examBlueprintId" | "kind" | "language">;

export async function loadExamOptionSource(
  { examBlueprintId, kind, language }: OptionGoal,
  wording: Wording = "store",
  known?: LearnerExamBlueprint | null,
) {
  if (kind !== "exam" || !examBlueprintId) {
    return null;
  }

  const [blueprint, skillGraph] = await Promise.all([
    known === undefined ? loadLearnerBlueprint({ examBlueprintId, language, wording }) : known,
    findExamSkillGraph({ examBlueprintId, language }),
  ]);

  return blueprint && { skillGraph, structure: readLearnerExamStructure(blueprint) };
}

/** Sets aside the skills of the subjects the learner doesn't take, and brings in the options they do. */
export async function chooseExamOptionSkills({
  goal,
  graph,
  picks,
  readSource = () => loadExamOptionSource(goal),
}: {
  goal: OptionGoal;
  graph: PlanGraph;
  picks: ExamPicks;
  readSource?: () => ReturnType<typeof loadExamOptionSource>;
}): Promise<PlanGraph> {
  const blueprint = await readSource();
  const structure = blueprint?.structure;
  const shared = joinOptionSkills(parsePlanGraph(blueprint?.skillGraph?.graph));
  const personal = joinOptionSkills(graph);

  if (!blueprint?.skillGraph && !structure) {
    return personal;
  }

  if (!structure) {
    return applySharedSizes(personal, shared);
  }

  const untaken = listUnchosenSubjects({ picks, structure });

  const joined = await addTakenFromSharedGraph({
    graph: personal,
    shared,
    structure,
    taken: listTakenOptions({ structure, untaken }),
  });

  return applySharedSizes(
    setAsideOptionSkills({
      areas: untaken,
      graph: joined,
      subjectsByArea: matchOptionAreas({ graph: joined, names: untaken, structure }),
    }),
    shared,
  );
}
