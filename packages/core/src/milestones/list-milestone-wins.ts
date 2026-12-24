import "server-only";
import { queryRows, sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSession } from "../users/get-session";
import {
  type MilestoneWinsInput,
  type MilestoneWinsPage,
  challengeWinKindSchema,
} from "./collection-contract";
import { CHALLENGE_WIN_PREFIX } from "./milestone-rules";

const PAGE_SIZE = 30;
const cursorSchema = z.tuple([z.iso.datetime(), uuidSchema()]);

export type MilestoneWinsResult =
  | { page: MilestoneWinsPage; status: "ready" }
  | { status: "invalidCursor" }
  | { status: "unauthorized" };

export async function listCurrentUserMilestoneWins({
  cursor,
}: MilestoneWinsInput = {}): Promise<MilestoneWinsResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const after =
    cursor &&
    cursorSchema.safeParse(Buffer.from(cursor, "base64url").toString("utf8").split("|")).data;

  if (cursor && !after) {
    return { status: "invalidCursor" };
  }

  const rows = await queryRows(
    sql`
    WITH page AS (
      SELECT id, key, earned_at, user_id FROM milestones
      WHERE user_id = ${session.user.id}::uuid AND kind = 'badge'
        AND key LIKE ${`${CHALLENGE_WIN_PREFIX}%`}
        ${after ? sql`AND (earned_at, id) < (${new Date(after[0])}, ${after[1]}::uuid)` : sql``}
      ORDER BY earned_at DESC, id DESC
      LIMIT ${PAGE_SIZE + 1}
    )
    SELECT page.id, page.earned_at AS "earnedAt", event.lesson_kind AS "lessonKind",
      NULLIF(event.title_snapshot, '') AS title
    FROM page LEFT JOIN LATERAL (
      SELECT lesson_kind, title_snapshot
      FROM learning_events
      WHERE user_id = page.user_id AND kind = 'checkpoint' AND ended_at IS NOT NULL
        AND content_ids @> jsonb_build_object('planItemId', substr(page.key, ${CHALLENGE_WIN_PREFIX.length + 1}))
        AND ended_at <= page.earned_at
      ORDER BY ended_at DESC, id DESC
      LIMIT 1
    ) event ON true
    ORDER BY page.earned_at DESC, page.id DESC
  `,
    {
      earnedAt: "pg/timestamp-date@1",
      id: "pg/text@1",
      lessonKind: { codecId: "pg/text@1", nullable: true },
      title: { codecId: "pg/text@1", nullable: true },
    },
  );

  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);

  return {
    page: {
      nextCursor:
        rows.length > PAGE_SIZE && last
          ? Buffer.from(`${last.earnedAt.toISOString()}|${last.id}`).toString("base64url")
          : null,
      wins: page.map(({ earnedAt, id, lessonKind, title }) => ({
        earnedAt: earnedAt.toISOString(),
        id,
        kind: challengeWinKindSchema.safeParse(lessonKind).data ?? null,
        title,
      })),
    },
    status: "ready",
  };
}
