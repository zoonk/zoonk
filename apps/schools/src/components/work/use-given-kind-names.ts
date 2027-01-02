import { type GivenKind } from "@/lib/school-paths";
import { useExtracted } from "next-intl";

export function useGivenKindNames(): Record<GivenKind, string> {
  const t = useExtracted();

  return {
    file: t("Something to hand in"),
    lesson: t({
      description: "Something a teacher may give a class: a lesson students do by themselves.",
      message: "A lesson",
    }),
    practice: t({
      description: "[class-exercises] A few questions a teacher gives a class.",
      id: "schoolPractice",
      message: "Practice",
    }),
    readAloud: t({
      description: "[noun] A text a child reads out loud.",
      message: "Reading aloud",
    }),
    test: t({ description: "Something a teacher may give a class.", message: "A test" }),
    writing: t({
      description: "Something a teacher may give a class: a text for them to write.",
      message: "Writing",
    }),
  };
}
