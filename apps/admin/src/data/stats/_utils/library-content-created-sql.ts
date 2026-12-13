import { getZonedTimestampSql } from "@/data/stats/_utils/stats-date-bucket";
import { type Sql, sql } from "@zoonk/db";

function createdDaySql({ column, timeZone }: { column: Sql; timeZone: string }): Sql {
  return sql`${getZonedTimestampSql({ column, timeZone })}::date`;
}

/**
 * Lesson outlines exist before their content, so a lesson counts by its creation date once
 * generated. `start` and `end` are instants; each row's day is its creation day in `timeZone`.
 */
export function getLibraryContentCreatedSql({
  end,
  start,
  timeZone,
}: {
  end: Date;
  start: Date;
  timeZone: string;
}): Sql {
  return sql`
    SELECT ${createdDaySql({ column: sql`courses.created_at`, timeZone })} AS date, 'courses' AS type, COUNT(*) AS count
    FROM courses
    WHERE
      courses.created_at >= ${start}
      AND courses.created_at <= ${end}
      AND EXISTS (SELECT 1 FROM course_chapters WHERE course_chapters.course_id = courses.id)
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'chapters' AS type, COUNT(*) AS count
    FROM library_chapters
    WHERE created_at >= ${start} AND created_at <= ${end} AND outline_status = 'completed'
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'lessons' AS type, COUNT(*) AS count
    FROM library_lessons
    WHERE created_at >= ${start} AND created_at <= ${end} AND content_status = 'completed'
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'steps' AS type, COUNT(*) AS count
    FROM library_steps
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'skills' AS type, COUNT(*) AS count
    FROM skills
    WHERE created_at >= ${start} AND created_at <= ${end} AND merged_into_id IS NULL
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'items' AS type, COUNT(*) AS count
    FROM items
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, CASE WHEN kind = 'image' THEN 'images' ELSE 'audio' END AS type, COUNT(*) AS count
    FROM media_assets
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY 1, kind

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'sources' AS type, COUNT(*) AS count
    FROM sources
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY 1

    UNION ALL

    SELECT ${createdDaySql({ column: sql`created_at`, timeZone })} AS date, 'examBlueprints' AS type, COUNT(*) AS count
    FROM exam_blueprints
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY 1
  `;
}
