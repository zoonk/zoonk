import { type TransactionClient, sql } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { toLessonOwnedBySql } from "../../library/_utils/content-organization";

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

  const rows = await db.$queryRaw<{ id: string }[]>(sql`
    WITH asked AS (SELECT unnest(${ids}::uuid[]) AS id),
    own_lessons AS (SELECT row.id FROM (SELECT l.* FROM library_lessons l WHERE ${toLessonOwnedBySql(organizationId)}) row WHERE true ${forEveryone})
    SELECT asked.id::text AS id FROM asked WHERE
      asked.id = ${organizationId}::uuid
      OR EXISTS (SELECT 1 FROM products row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM courses row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${forEveryone})
      OR EXISTS (SELECT 1 FROM library_chapters row LEFT JOIN courses home ON home.id = row.home_course_id
        WHERE row.id = asked.id AND COALESCE(row.organization_id, home.organization_id) = ${organizationId}::uuid ${forEveryone})
      OR EXISTS (SELECT 1 FROM own_lessons row WHERE row.id = asked.id)
      OR EXISTS (SELECT 1 FROM library_steps row JOIN own_lessons ON own_lessons.id = row.lesson_id WHERE row.id = asked.id)
      OR EXISTS (SELECT 1 FROM items row WHERE row.id = asked.id ${askedByEveryone} AND (row.organization_id = ${organizationId}::uuid
        OR (row.organization_id IS NULL AND EXISTS (SELECT 1 FROM library_steps step JOIN own_lessons ON own_lessons.id = step.lesson_id
          WHERE step.item_id = row.id))))
      OR EXISTS (SELECT 1 FROM answer_explanations row
        LEFT JOIN library_steps step ON step.id = row.step_id LEFT JOIN items item ON item.id = row.item_id
        WHERE row.id = asked.id AND ((item.organization_id = ${organizationId}::uuid AND (${seesTeam} OR NOT item.team_only)) OR step.lesson_id IN (SELECT id FROM own_lessons)))
      OR EXISTS (SELECT 1 FROM brand_sites row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_pages row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM brand_documents row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid ${readByEveryone})
      OR EXISTS (SELECT 1 FROM brand_openings row WHERE row.id = asked.id AND row.organization_id = ${organizationId}::uuid)
      OR EXISTS (SELECT 1 FROM sources row WHERE row.id = asked.id ${forEveryone} AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM brand_document_sources link JOIN brand_documents doc ON doc.id = link.document_id
          WHERE link.source_id = row.id AND doc.organization_id = ${organizationId}::uuid AND (${seesTeam} OR doc.audience = 'public'))
        OR EXISTS (SELECT 1 FROM library_lesson_sources link JOIN own_lessons ON own_lessons.id = link.lesson_id WHERE link.source_id = row.id)
        OR EXISTS (SELECT 1 FROM library_steps step JOIN own_lessons ON own_lessons.id = step.lesson_id WHERE step.source_id = row.id)))
      OR EXISTS (SELECT 1 FROM media_assets row WHERE row.id = asked.id ${forEveryone} AND (row.organization_id = ${organizationId}::uuid
        OR EXISTS (SELECT 1 FROM library_steps step JOIN own_lessons ON own_lessons.id = step.lesson_id WHERE step.media_asset_id = row.id)
        OR EXISTS (SELECT 1 FROM library_step_option_pictures picture JOIN library_steps step ON step.id = picture.step_id
          JOIN own_lessons ON own_lessons.id = step.lesson_id WHERE picture.media_asset_id = row.id)))
      OR EXISTS (SELECT 1 FROM lesson_skills link JOIN own_lessons ON own_lessons.id = link.lesson_id WHERE link.skill_id = asked.id)
      OR EXISTS (SELECT 1 FROM lesson_words link JOIN own_lessons ON own_lessons.id = link.lesson_id WHERE link.word_id = asked.id)
      OR EXISTS (SELECT 1 FROM lesson_sentences link JOIN own_lessons ON own_lessons.id = link.lesson_id WHERE link.sentence_id = asked.id)
  `);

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
