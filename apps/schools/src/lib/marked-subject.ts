import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { notFound } from "next/navigation";

/** The subjects of a class whose marks this person sees, and the one a page is about: the one `asked` for, or the first. */
export function getMarkedSubjects(
  { subjects }: Pick<SeenClass, "subjects">,
  asked: string | string[] | undefined,
) {
  const marked = subjects
    .filter(({ maySeeMarks }) => maySeeMarks)
    .map(({ id, key, name }) => ({ id, key, name }));

  const subject = marked.find(({ id }) => id === asked) ?? marked[0] ?? notFound();
  return { marked, subject };
}
