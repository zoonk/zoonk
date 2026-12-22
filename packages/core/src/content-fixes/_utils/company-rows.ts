import { type TransactionClient, sql } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { toLessonOwnedBySql } from "../../library/_utils/content-organization";

function idsIn(value: unknown): string[] {
  return collectJsonStrings(value).flatMap((text) => (isUuid(text) ? [text.toLowerCase()] : []));
}

/** The company's own rows among `ids`, and the shared ones its own content already uses. */
async function findCompanyIds(
  db: TransactionClient,
  { ids, organizationId }: { ids: string[]; organizationId: string },
): Promise<Set<string>> {
  // Each check starts from an asked id. Listing the company's lessons first would read every lesson.
  const isOwn = toLessonOwnedBySql(organizationId);

  const rows = await db.$queryRaw<{ id: string }[]>(sql`
    WITH asked AS (SELECT unnest(${ids}::uuid[]) AS id)
    SELECT asked.id::text AS id FROM asked WHERE
      asked.id = ${organizationId}::uuid
      OR EXISTS (SELECT 1 FROM products row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM courses row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM library_chapters row LEFT JOIN courses home ON home.id = row.home_course_id
        WHERE row.id = asked.id AND COALESCE(row.organization_id, home.organization_id) = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM library_lessons l WHERE l.id = asked.id AND ${isOwn})
      OR EXISTS (SELECT 1 FROM library_steps row JOIN library_lessons l ON l.id = row.lesson_id WHERE row.id = asked.id AND ${isOwn})
      OR EXISTS (SELECT 1 FROM items row WHERE row.id = asked.id AND (row.organization_id = ${organizationId}::uuid
        OR (row.organization_id IS NULL AND EXISTS (SELECT 1 FROM library_steps step JOIN library_lessons l ON l.id = step.lesson_id
          WHERE step.item_id = row.id AND ${isOwn}))))
      OR EXISTS (SELECT 1 FROM answer_explanations row
        LEFT JOIN library_steps step ON step.id = row.step_id LEFT JOIN items item ON item.id = row.item_id
        WHERE row.id = asked.id AND (item.organization_id = ${organizationId}::uuid OR EXISTS (
          SELECT 1 FROM library_lessons l WHERE l.id = step.lesson_id AND ${isOwn})))
      OR EXISTS (SELECT 1 FROM brand_sites row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_pages row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_documents row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_openings row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_problems row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM sources row WHERE row.id = asked.id AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM brand_document_sources link JOIN brand_documents doc ON doc.id = link.document_id
          WHERE link.source_id = row.id AND doc.organization_id = ${organizationId}::uuid)
        OR EXISTS (SELECT 1 FROM library_lesson_sources link JOIN library_lessons l ON l.id = link.lesson_id WHERE link.source_id = row.id AND ${isOwn})
        OR EXISTS (SELECT 1 FROM library_steps step JOIN library_lessons l ON l.id = step.lesson_id WHERE step.source_id = row.id AND ${isOwn})))
      OR EXISTS (SELECT 1 FROM media_assets row WHERE row.id = asked.id AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM library_steps step JOIN library_lessons l ON l.id = step.lesson_id WHERE step.media_asset_id = row.id AND ${isOwn})
        OR EXISTS (SELECT 1 FROM library_step_option_pictures picture JOIN library_steps step ON step.id = picture.step_id
          JOIN library_lessons l ON l.id = step.lesson_id WHERE picture.media_asset_id = row.id AND ${isOwn})))
      OR EXISTS (SELECT 1 FROM lesson_skills link JOIN library_lessons l ON l.id = link.lesson_id WHERE link.skill_id = asked.id AND ${isOwn})
      OR EXISTS (SELECT 1 FROM lesson_words link JOIN library_lessons l ON l.id = link.lesson_id WHERE link.word_id = asked.id AND ${isOwn})
      OR EXISTS (SELECT 1 FROM lesson_sentences link JOIN library_lessons l ON l.id = link.lesson_id WHERE link.sentence_id = asked.id AND ${isOwn})
  `);

  return new Set(rows.map((row) => row.id));
}

/**
 * Refuses a change that names anything outside the company, wherever in it the id sits. A row of
 * someone else's gets the same answer as an id that doesn't exist, so asking never tells them apart.
 * It runs before a handler reads any row, so a new handler is covered without doing anything.
 */
export async function companyRowProblem(
  db: TransactionClient,
  { named, organizationId }: { named: unknown; organizationId: string },
): Promise<string | null> {
  const ids = [...new Set(idsIn(named))];

  if (ids.length === 0) {
    return null;
  }

  const found = await findCompanyIds(db, { ids, organizationId });
  const missing = ids.find((id) => !found.has(id));

  return missing ? `Nothing of yours has the id ${missing}.` : null;
}
