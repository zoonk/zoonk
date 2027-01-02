import { useExtracted } from "next-intl";
import { type SeenClassKeys } from "./use-login-card";

/** What each student has of their own. Older ones have a card in place of pictures. */
export function useStudentKeysTitle({ students }: Pick<SeenClassKeys, "students">): string {
  const t = useExtracted();

  return students.some(({ way }) => way === "pictures")
    ? t({
        description:
          "Opens each student's own number and the pictures they log in with, which go with their class's code.",
        message: "Their numbers and pictures",
      })
    : t({
        description:
          "Opens each student's own number, which they log in with beside their class's code.",
        message: "Their numbers",
      });
}

export function StudentKeysTitle(props: Pick<SeenClassKeys, "students">) {
  return useStudentKeysTitle(props);
}
