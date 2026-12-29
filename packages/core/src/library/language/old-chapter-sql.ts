import "server-only";
import { sql } from "@zoonk/db";
import { getSceneKey } from "./scene-lesson-identity";

/**
 * A language chapter `ch` outlined before chapters closed with a scene, which every one has since.
 * It's what tells an old band from a new one, so a band outlined again is never listed again, and
 * what keeps the chapters and lessons of an old one out of a new one.
 */
export const OLD_CHAPTER_SQL = sql`(
  ch.owner_id IS NULL AND ch.organization_id IS NULL AND NOT EXISTS (
    SELECT 1 FROM chapter_lessons closing JOIN library_lessons scene ON scene.id = closing.lesson_id
    WHERE closing.chapter_id = ch.id AND starts_with(scene.identity_key, ${getSceneKey("")})
  )
)`;
