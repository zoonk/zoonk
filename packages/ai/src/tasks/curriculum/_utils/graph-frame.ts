import { z } from "zod";
import { type SkillGraphParams } from "../skill-graph-calls";
import { type AudienceCourse, courseSchema, graphCourseSchema } from "./graph-courses";

export const phaseSchema = z.object({ milestone: z.string(), title: z.string() });

const frameSchema = z.object({
  courses: z.array(courseSchema),
  phases: z.array(phaseSchema),
  sections: z.array(
    z.object({
      area: z.string(),
      course: z.string(),
      estimatedLessons: z.number(),
      phases: z.array(z.number()),
      skills: z.number(),
      subject: z.string(),
    }),
  ),
});

export function graphFrameSchema(params: SkillGraphParams) {
  return frameSchema.extend({ courses: z.array(graphCourseSchema(params)) });
}

export type GraphFrame = Omit<z.infer<typeof frameSchema>, "courses"> & {
  courses: AudienceCourse[];
};
