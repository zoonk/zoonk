import { type SQL, type TransactionClient, sql } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { COMPANY_WRITER } from "../../library/courses/whole-course";

/** Whose rows, and whether what only the company's team sees is among them. */
export type CompanyViewer = { organizationId: string; seesTeam: boolean };

export function idsIn(value: unknown): string[] {
  return collectJsonStrings(value).flatMap((text) => (isUuid(text) ? [text.toLowerCase()] : []));
}

/**
 * The company's own rows among `ids`, and the shared ones its own content already uses. A kind of
 * row that can be the team's alone says here how it's told apart.
 */
async function findCompanyIds(
  db: TransactionClient,
  { ids, organizationId, seesTeam }: CompanyViewer & { ids: string[] },
): Promise<Set<string>> {
  const forEveryone = seesTeam ? sql`` : sql`AND row.visibility = 'public'`;
  const askedByEveryone = seesTeam ? sql`` : sql`AND NOT row.team_only`;
  const readByEveryone = seesTeam ? sql`` : sql`AND row.audience = 'public'`;

  /**
   * One of the company's lessons this viewer may see. Every row reached through a lesson goes through
   * here, so none can skip the rule. It starts from the lesson it's given: listing the company's
   * lessons first would read every lesson there is.
   */
  const isSeenLesson = (lessonId: SQL) => sql`EXISTS (
    SELECT 1 FROM library_lessons l
    WHERE l.id = ${lessonId} AND l.organization_id = ${organizationId}::uuid
      AND (${seesTeam} OR l.visibility = 'public'))`;

  // An explanation our AI wrote holds what someone typed, so the company reaches only its own.
  const rows = (
    await db.execute<{ id: string }>(sql`
    WITH asked AS (SELECT unnest(${sql.param(ids)}::uuid[]) AS id)
    SELECT asked.id::text AS id FROM asked WHERE
      asked.id = ${organizationId}::uuid
      OR EXISTS (SELECT 1 FROM products row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM courses row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${forEveryone})
      OR EXISTS (SELECT 1 FROM library_chapters row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${forEveryone})
      OR ${isSeenLesson(sql`asked.id`)}
      OR EXISTS (SELECT 1 FROM library_steps row WHERE row.id = asked.id AND ${isSeenLesson(sql`row.lesson_id`)})
      OR EXISTS (SELECT 1 FROM items row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${askedByEveryone})
      OR EXISTS (SELECT 1 FROM answer_explanations row
        LEFT JOIN library_steps step ON step.id = row.step_id LEFT JOIN items item ON item.id = row.item_id
        WHERE row.id = asked.id AND row.model = ${COMPANY_WRITER} AND ((item.organization_id = ${organizationId}::uuid AND (${seesTeam} OR NOT item.team_only))
          OR ${isSeenLesson(sql`step.lesson_id`)}))
      OR EXISTS (SELECT 1 FROM tutor_shared_answers row JOIN library_steps step ON step.id = row.step_id
        WHERE row.id = asked.id AND ${isSeenLesson(sql`step.lesson_id`)})
      OR EXISTS (SELECT 1 FROM tutor_figures row JOIN library_steps step ON step.id = row.step_id
        WHERE row.id = asked.id AND ${isSeenLesson(sql`step.lesson_id`)})
      OR EXISTS (SELECT 1 FROM chapter_mind_maps map JOIN library_chapters row ON row.id = map.chapter_id
        WHERE map.id = asked.id AND row.organization_id = ${organizationId}::uuid ${forEveryone})
      OR EXISTS (SELECT 1 FROM brand_sites row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_topics row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM product_uses row JOIN products product ON product.id = row.product_id
        WHERE row.id = asked.id AND product.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_pages row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_documents row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${readByEveryone})
      OR EXISTS (SELECT 1 FROM brand_openings row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM opening_lines row JOIN brand_openings opening ON opening.id = row.opening_id
        WHERE row.id = asked.id AND opening.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_problems row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM sources row WHERE row.id = asked.id ${forEveryone} AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM brand_document_sources link JOIN brand_documents doc ON doc.id = link.document_id
          WHERE link.source_id = row.id AND doc.organization_id = ${organizationId}::uuid AND (${seesTeam} OR doc.audience = 'public'))
        OR EXISTS (SELECT 1 FROM library_lesson_sources link WHERE link.source_id = row.id AND ${isSeenLesson(sql`link.lesson_id`)})
        OR EXISTS (SELECT 1 FROM library_steps step WHERE step.source_id = row.id AND ${isSeenLesson(sql`step.lesson_id`)})))
      OR EXISTS (SELECT 1 FROM media_assets row WHERE row.id = asked.id ${forEveryone} AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM library_steps step WHERE step.media_asset_id = row.id AND ${isSeenLesson(sql`step.lesson_id`)})
        OR EXISTS (SELECT 1 FROM library_step_option_pictures picture JOIN library_steps step ON step.id = picture.step_id
          WHERE picture.media_asset_id = row.id AND ${isSeenLesson(sql`step.lesson_id`)})))
      OR EXISTS (SELECT 1 FROM brand_attachments row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM skills row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${forEveryone})
      OR EXISTS (SELECT 1 FROM lesson_skills link WHERE link.skill_id = asked.id AND ${isSeenLesson(sql`link.lesson_id`)})
      OR EXISTS (SELECT 1 FROM lesson_words link WHERE link.word_id = asked.id AND ${isSeenLesson(sql`link.lesson_id`)})
      OR EXISTS (SELECT 1 FROM lesson_sentences link WHERE link.sentence_id = asked.id AND ${isSeenLesson(sql`link.lesson_id`)})
  `)
  ).rows;

  return new Set(rows.map((row) => row.id));
}

/**
 * Refuses a change that names anything outside the company, wherever in it the id sits. A row of
 * someone else's, or one kept from this viewer, gets the same answer as an id that doesn't exist, so
 * asking never tells them apart.
 * It runs before a handler reads any row, so a new handler is covered without doing anything.
 */
export async function companyRowProblem(
  db: TransactionClient,
  named: unknown,
  viewer: CompanyViewer,
): Promise<string | null> {
  const ids = [...new Set(idsIn(named))];

  if (ids.length === 0) {
    return null;
  }

  const found = await findCompanyIds(db, { ...viewer, ids });
  const missing = ids.find((id) => !found.has(id));

  return missing ? `Nothing of yours has the id ${missing}.` : null;
}

/** The ids among `named` that only the company's team may see. */
export async function findTeamIds(
  db: TransactionClient,
  named: unknown,
  { organizationId }: Pick<CompanyViewer, "organizationId">,
): Promise<Set<string>> {
  const ids = [...new Set(idsIn(named))];

  if (ids.length === 0) {
    return new Set();
  }

  const [all, open] = [
    await findCompanyIds(db, { ids, organizationId, seesTeam: true }),
    await findCompanyIds(db, { ids, organizationId, seesTeam: false }),
  ];

  return new Set([...all].filter((id) => !open.has(id)));
}
