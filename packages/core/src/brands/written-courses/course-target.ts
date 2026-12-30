/**
 * What our AI writes a course for: how the company works (`culture`, by the company's id) and each of
 * its jobs, once in every language its page offers, or what its team asked for (`team`, by the
 * course's own id), which only its people study.
 */
export type CourseTarget =
  | { id: string; kind: "culture" | "opening"; language: string }
  | { id: string; kind: "team" };
