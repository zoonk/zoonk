import { type Roll } from "../attendance/see-roll";

/** What a screen showing this roll sends back with it. */
export function toSeen({ revision, students }: Roll) {
  return {
    marks: students.flatMap(({ code, enrollmentId }) =>
      code && revision > 0 ? [{ code, enrollmentId }] : [],
    ),
    revision,
    students: students.map(({ enrollmentId }) => enrollmentId),
  };
}
