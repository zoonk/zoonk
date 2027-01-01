import "server-only";
import { getChildren, getTeachers } from "@zoonk/core/schools/families/get-family";

/** Whoever teaches a child of whoever is reading, to say so beside their name. Nobody, for who has no child here. */
export async function readTeacherIds(): Promise<ReadonlySet<string>> {
  const children = await getChildren();

  const answers = await Promise.all(
    (children.status === "ready" ? children.data : []).map(({ id }) =>
      getTeachers({ personId: id }),
    ),
  );

  return new Set(
    answers.flatMap((answer) => (answer.status === "ready" ? answer.data.map(({ id }) => id) : [])),
  );
}
