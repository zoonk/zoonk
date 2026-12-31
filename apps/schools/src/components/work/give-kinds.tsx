import { type GivenKind, getGivePath } from "@/lib/school-paths";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { useExtracted } from "next-intl";
import { Door, Doors } from "../look/doors";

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

/** What a teacher may give, by its picture. A kind with nothing to give yet isn't here. */
export function GiveKinds({
  classId,
  classSubjectId,
  menu: { canListen, lessons, skills, topics },
  personIds,
}: {
  classId: string;
  classSubjectId: string;
  menu: GiveMenu;
  /** Whom the teacher came here for. */
  personIds: readonly string[];
}) {
  const names = useGivenKindNames();

  const kinds: GivenKind[] = [
    ...(lessons.length + topics.length > 0 ? (["lesson"] as const) : []),
    ...(skills.length > 0 ? (["practice"] as const) : []),
    "test",
    "writing",
    ...(canListen ? (["readAloud"] as const) : []),
    "file",
  ];

  return (
    <Doors>
      {kinds.map((kind) => (
        <Door
          key={kind}
          kind={kind}
          open={{
            href: getGivePath({ classId, make: kind, personIds, subjectId: classSubjectId }),
          }}
          title={names[kind]}
        />
      ))}
    </Doors>
  );
}
