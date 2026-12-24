import "server-only";
import { prisma, queryRows, sql } from "@zoonk/db";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { oweFollowUps } from "../../../follow-ups/owe-follow-ups";
import { hasUnplacedAreas } from "../../curriculum/settle-notice-areas";
import { MissingExamWordsError } from "./exam-words";
import { readPlacementTarget } from "./place-stored-exam-skills";
import { storedSkills } from "./settle-stored-areas";
import { toWrittenPartText } from "./written-part-word";

/** A pre-wording plan in the notice language never passes through a translation write. */
export async function oweStoredExamPlacements(after: string | null): Promise<string | null> {
  const plans = await queryRows(
    sql`
    SELECT p.id, g.user_id AS "userId", b.id AS "examBlueprintId", locale.goal AS language
    FROM plans p JOIN goals g ON g.id=p.goal_id JOIN exam_blueprints b ON b.id=g.exam_blueprint_id
    CROSS JOIN LATERAL (SELECT lower(split_part(replace(g.language,'_','-'),'-',1)) AS goal,
      lower(split_part(replace(b.language,'_','-'),'-',1)) AS documents) locale
    LEFT JOIN exam_blueprint_words w ON w.exam_blueprint_id=b.id AND w.language=locale.goal
    WHERE g.kind='exam' AND locale.goal=ANY(${[...SUPPORTED_LOCALES]}::text[])
      AND (locale.goal=locale.documents OR w.worded_at IS NOT NULL)
      AND (${after}::uuid IS NULL OR p.id>${after}::uuid)
      AND b.structure @? '$.subjects[*].name'
      AND NOT EXISTS (SELECT 1 FROM follow_ups f WHERE f.user_id=g.user_id AND f.kind='place_exam_skills' AND f.key=p.id::text AND f.failed_at IS NULL)
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(jsonb_path_query_array(p.graph,'$.skills[*]') ||
          jsonb_path_query_array(p.graph,'$.optionSkills[*]') || jsonb_path_query_array(p.graph,'$.extraSkills[*]')) skill
        WHERE skill ? 'skillId' AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements(jsonb_path_query_array(b.structure,'$.subjects[*].name') ||
            jsonb_path_query_array(b.structure,'$.mock.sections[*] ? (@.kind == "written").name')) section
          WHERE skill->>'area'=coalesce(
            w.words->>((section #>> '{}') || ${toWrittenPartText("")}::text),w.words->>(section #>> '{}'),section #>> '{}')
        )
      )
    ORDER BY p.id LIMIT 50
  `,
    { examBlueprintId: "pg/text@1", id: "pg/text@1", language: "pg/text@1", userId: "pg/text@1" },
  );

  await Promise.all(
    plans.map(async ({ userId, ...plan }) => {
      const input = { ...plan, target: "plan" as const };

      const snapshot = await readPlacementTarget(prisma, input, userId).catch((error: unknown) => {
        if (error instanceof MissingExamWordsError) {
          return null;
        }

        throw error;
      });

      if (snapshot && hasUnplacedAreas(snapshot.outline, storedSkills(snapshot.graph))) {
        await oweFollowUps({
          followUps: [{ input, kind: "placeExamSkills" }],
          keepExisting: true,
          userId,
        });
      }
    }),
  );

  return plans.at(-1)?.id ?? null;
}
