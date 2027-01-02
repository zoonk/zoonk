"use client";

import { type GivenKind, getGivePath } from "@/lib/school-paths";
import { type GiveMenu } from "@zoonk/core/schools/work/get-to-give";
import { Door, Doors } from "../look/doors";
import { useGiveTo } from "./give-draft";
import { useGivenKindNames } from "./use-given-kind-names";

/** What a teacher may give, by its picture. A kind with nothing to give yet isn't here. */
export function GiveKinds({
  classId,
  classSubjectId,
  menu: { canListen, lessons, skills, topics },
  personIds,
}: {
  classId: string;
  classSubjectId: string;
  menu: Pick<GiveMenu, "canListen" | "lessons" | "skills" | "topics">;
  /** Whom the teacher came here for. */
  personIds: readonly string[];
}) {
  const to = useGiveTo(personIds);
  const names = useGivenKindNames();

  const isClass = to.personIds.length === 0;

  const kinds: GivenKind[] = [
    ...(lessons.length > 0 || (isClass && topics.length > 0) ? (["lesson"] as const) : []),
    ...(skills.length > 0 ? (["practice"] as const) : []),
    ...(isClass ? (["test"] as const) : []),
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
          open={{ href: getGivePath({ classId, make: kind, ...to, subjectId: classSubjectId }) }}
          title={names[kind]}
        />
      ))}
    </Doors>
  );
}
