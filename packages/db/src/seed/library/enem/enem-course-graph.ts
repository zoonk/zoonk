import { type TransactionClient, tables } from "../../../index";
import { SEED_LANGUAGES } from "../../_utils/localize";
import { SEED_PROVENANCE } from "../../_utils/provenance";
import { anaGraph } from "../../learners/personas/ana-graph";
import { libraryIds } from "../library-ids";
import { findSkillIds, skillIdOf } from "../write-skills";
import { enemCourse } from "./enem-course";

/** Keeps a graph the app already wrote; learner plans aren't read. */
export async function writeEnemCourseGraph(db: TransactionClient) {
  await Promise.all(
    SEED_LANGUAGES.map(async (language) => {
      const skills = await findSkillIds({ course: enemCourse, db, language });

      const graph = {
        phases: [{ milestone: null, name: enemCourse.title.in(language) }],
        skills: anaGraph.map((entry) => ({
          area: entry.area.in(language),
          courseIds: [libraryIds.course("enem", language)],
          lessons: entry.lessons,
          name:
            enemCourse.skills.find((skill) => skill.key === entry.skill)?.name.in(language) ??
            entry.skill,
          ...(entry.outcome && { outcome: true }),
          round: 0,
          skillId: skillIdOf(enemCourse, skills, entry.skill),
          topics: entry.topics.map((topic) => topic.in(language)),
          weight: entry.weight,
        })),
      };

      await db
        .insert(tables.examSkillGraphs)
        .values({
          examBlueprintId: libraryIds.blueprint("enem", language),
          generatedAt: new Date(),
          graph,
          language,
          primaryCourseId: libraryIds.course("enem", language),
          ...SEED_PROVENANCE,
        })
        .onConflictDoUpdate({
          set: { primaryCourseId: libraryIds.course("enem", language) },
          target: [tables.examSkillGraphs.examBlueprintId, tables.examSkillGraphs.language],
        });
    }),
  );
}
