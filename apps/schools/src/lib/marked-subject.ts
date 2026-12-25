import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { notFound } from "next/navigation";

/** The subject a page of a class's marks is about: the one `asked` for, or its first. None where its marks can't be seen. */
export function getMarkedSubject(
  { may, subjects }: Pick<SeenClass, "may" | "subjects">,
  asked: string | string[] | undefined,
) {
  const subject = subjects.find(({ id }) => id === asked) ?? subjects[0];
  return may.seeMarks && subject ? subject : notFound();
}
