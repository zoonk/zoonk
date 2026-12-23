import { holdNamedLessons } from "@zoonk/core/teams/writing/hold-named-lessons";

export async function holdNamedLessonsStep(input: Parameters<typeof holdNamedLessons>[0]) {
  "use step";
  return holdNamedLessons(input);
}
