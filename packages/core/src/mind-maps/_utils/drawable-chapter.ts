import "server-only";
import { sql } from "@zoonk/db";

/**
 * Whether a map can draw the library chapter `c` for the goal `g`: a language's words and what is
 * played on an instrument have no ideas to connect.
 */
export const drawableChapter = sql`(
  g.kind <> 'language' AND c.target_language IS NULL AND NOT EXISTS (
    SELECT 1 FROM courses home WHERE home.id = c.home_course_id AND home.instrument IS NOT NULL
  )
)`;
