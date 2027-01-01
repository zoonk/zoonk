import { type seeLaw } from "@zoonk/core/teams/required/see-law";
import { useExtracted } from "next-intl";
import { type z } from "zod";

export type WayTaught = z.output<typeof seeLaw.output>["taught"];

/** Whether a course of ours teaches it, written or not yet. */
export function isOurs(taught: WayTaught): boolean {
  return taught === "here" || taught === "soon";
}

/** Why nobody takes it here, in two or three words. Null for a course of ours. */
export function useNoCourseLabel(): (taught: WayTaught) => string | null {
  const t = useExtracted();

  const labelOf = (taught: WayTaught): string | null => {
    if (isOurs(taught)) {
      return null;
    }

    if (taught === "noCourse") {
      return t({
        description: "Beside a training a law asks for that Zoonk has no course on.",
        message: "No course yet",
      });
    }

    return taught === "inPerson"
      ? t({
          description: "Beside a training that a person has to teach, never a screen.",
          message: "In person",
        })
      : t({
          description:
            "Beside a training a law asks for with more hours than our course has, so the company gives it another way.",
          message: "Given another way",
        });
  };

  return labelOf;
}
