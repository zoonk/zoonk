import { db, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { buildRoleKey } from "../library/exams/exam-identity";
import { EGE_PHYSICS, EGE_PHYSICS_SHARED_PAPER } from "./ege-physics-exam";

const MATH = "Mathematical Methods";
const EXPERIMENTS = "Experimental Methods";
const QUANTUM = "Квантовая физика";

/**
 * Where an English plan built before its Russian notice was worded left Maya's skills: the
 * notice's sections in Russian, beside English groups that match none of them. "Functions and
 * graphs" teaches skills of two of those groups.
 */
const AREAS: Record<string, string> = {
  "Add vectors": MATH,
  "Apply F = ma": "Механика",
  "Compare numbers by their powers of ten": EXPERIMENTS,
  "Describe a function as input and output": MATH,
  "Describe a vector": MATH,
  "Describe an electric field": "Электродинамика",
  "Describe the parts of an atom": "Molecular Physics and Thermodynamics",
  "Differentiate with the power rule": "Механика",
  "Explain light as an electromagnetic wave": "Электродинамика",
  "Explain what Bell tests showed": "Extended-Response Problems",
  "Find a percent of a number": MATH,
  "Find a rate of change at an instant": "Механика",
  "Find an area under a curve": "Механика",
  "Multiply and divide in scientific notation": EXPERIMENTS,
  "Predict interference": "Электродинамика",
  "Read a fraction as a division": MATH,
  "Read slope as a rate of change": MATH,
  "Read values from a graph": EXPERIMENTS,
  "Relate speed, wavelength and frequency": "Электродинамика",
  "Solve a linear equation": MATH,
  "Turn a word problem into an equation": MATH,
  "Use conservation of energy": "МКТ и термодинамика",
  "Use powers of ten": EXPERIMENTS,
  "Write a number in scientific notation": EXPERIMENTS,
};

const WRITTEN_AREA = "Extended-Response Problems";

/** Exam day, as the paper's edition gives its year. */
const EXAM_DATE = new Date("2027-06-01T00:00:00.000Z");

/**
 * Maya's copy, turned into an English learner preparing the Russian physics paper whose plan was
 * built before the paper's words were translated: no model call, the rows the old release wrote.
 * The blueprint is the copy's own, so wording it changes no other learner.
 */
export async function writeForeignExamPlan({
  goalId,
  userId,
}: {
  goalId: string;
  userId: string;
}): Promise<void> {
  const [goal, plan] = await Promise.all([
    db.query.goals.findFirst({ columns: { language: true }, where: { id: goalId } }).then(foundRow),
    db.query.plans
      .findFirst({ columns: { graph: true, id: true }, where: { goalId } })
      .then(foundRow),
  ]);

  const graph = isJsonObject(plan.graph) ? plan.graph : {};
  const skills = graph.skills;

  if (goal.language !== "en" || !Array.isArray(skills)) {
    throw new Error(
      "--state foreign-exam needs Maya's English plan: pnpm dev:persona maya --state foreign-exam.",
    );
  }

  const { name, ...paper } = EGE_PHYSICS;

  const { id: examId } = foundRow(
    await db
      .insert(tables.exams)
      .values({
        country: "RU",
        identityKey: `private:${userId}:persona-ege-physics-${goalId}`,
        language: paper.language,
        name,
        ownerId: userId,
        visibility: "private",
      })
      .returning({ id: tables.exams.id }),
  );

  const exam = foundRow(
    await db
      .insert(tables.examBlueprints)
      .values({
        ...paper,
        examId,
        model: "zoonk/hand-written",
        ownerId: userId,
        promptVersion: "seed-v2",
        roleKey: buildRoleKey(paper.role),
        runId: "seed-v2",
        structure: { ...EGE_PHYSICS.structure, ...EGE_PHYSICS_SHARED_PAPER },
      })
      .returning(),
  );

  const title = "Pass the ЕГЭ physics paper";

  await db
    .update(tables.goals)
    .set({
      displayName: title,
      examBlueprintId: exam.id,
      kind: "exam",
      prompt: "I want to pass the ЕГЭ physics paper",
      targetDate: EXAM_DATE,
      title,
    })
    .where(eq(tables.goals.id, goalId))
    .returning({ id: tables.goals.id })
    .then(foundRow);

  const placed = skills.map((skill) => {
    if (!isJsonObject(skill) || typeof skill.name !== "string") {
      return skill;
    }

    const area = AREAS[skill.name] ?? QUANTUM;
    return { ...skill, area, ...(area === WRITTEN_AREA && { outcome: true }) };
  });

  await db
    .update(tables.plans)
    .set({ graph: { ...graph, skills: placed } })
    .where(eq(tables.plans.id, plan.id))
    .returning({ id: tables.plans.id })
    .then(foundRow);

  // The release that adds exam words registers every existing learner's language this way.
  await db.insert(tables.examBlueprintWords).values({ examBlueprintId: exam.id, language: "en" });
}
