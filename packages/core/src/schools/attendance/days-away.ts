import { sql } from "@zoonk/db";

/** Everyone a `roll` expected, their `enrollment`, and the `mark` they got in it, if any. */
export const EXPECTED = sql`attendance_rolls roll
  CROSS JOIN LATERAL unnest(roll.expected) AS due(id)
  JOIN enrollments enrollment ON enrollment.id = due.id
  LEFT JOIN attendance_marks mark ON mark.roll_id = roll.id AND mark.enrollment_id = due.id`;

/** Away for a day only when every roll of it says so. */
export const IS_AWAY = sql`bool_and(mark.meaning IS NOT NULL AND mark.meaning IN ('excused', 'unexcused'))`;

export const WAS_DUE = sql`mark.meaning IS DISTINCT FROM 'notExpected'`;
