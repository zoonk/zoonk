import { z } from "zod";
import { type SkillGraphParams } from "../skill-graph-calls";
import { startsWithSubject } from "../skill-graph-system-prompt";
import { COURSE_LEVELS } from "./course-levels";

export const courseSchema = z.object({
  countrySpecific: z.boolean(),
  key: z.string(),
  levels: z.array(z.enum(COURSE_LEVELS)),
  title: z.string(),
});

const supportingCourseSchema = courseSchema.extend({ supporting: z.boolean() });
const outsideFieldShape = { outsideField: z.boolean() };

type GraphCourse = z.infer<typeof courseSchema> & { outsideField?: boolean; supporting?: boolean };

/** A course as the graph's readers get it: written for practitioners or for everyone. */
export type AudienceCourse = z.infer<typeof courseSchema> & { practitioner?: boolean };

/** Only a practitioner's graph marks the courses outside the learner's field. */
export function graphCourseSchema(params: SkillGraphParams): z.ZodType<GraphCourse> {
  if (startsWithSubject(params)) {
    return params.practitioner
      ? supportingCourseSchema.extend(outsideFieldShape)
      : supportingCourseSchema;
  }

  return params.practitioner ? courseSchema.extend(outsideFieldShape) : courseSchema;
}

/**
 * A practitioner's graph is written for their field, so each of its courses is written for
 * practitioners unless the graph marks it outside the field, where it stays shared with everyone.
 */
export function toAudienceCourses<TCourse extends GraphCourse>({
  courses,
  params,
}: {
  courses: readonly TCourse[];
  params: SkillGraphParams;
}) {
  return courses.map(({ outsideField, ...course }) =>
    params.practitioner ? { ...course, practitioner: !outsideField } : course,
  );
}
