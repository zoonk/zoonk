"use client";

import { getGivePath } from "@/lib/school-paths";
import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { MakeFirstQuestions, MakeMoreQuestions } from "../library/make-questions";
import { getKindPicture } from "../look/kind-stickers";
import { GiveCover } from "./give-cover";
import { useGiveTo } from "./give-draft";
import { useGivenKindNames } from "./use-given-kind-names";

/** The one thing they picked from a shelf, ready to give. */
export function GivePicked({
  what,
  ...shown
}: Omit<React.ComponentProps<typeof GiveCover>, "chip" | "isNamed">) {
  const names = useGivenKindNames();
  const { classId, classSubjectId, forIds } = shown;

  const to = useGiveTo(forIds);

  return (
    <PlaceChildPage
      back={{
        href: getGivePath({ classId, make: what.kind, ...to, subjectId: classSubjectId }),
        label: names[what.kind],
      }}
      title={what.title}
    >
      <GiveCover {...shown} isNamed what={what} />
      {shown.given.making && <MakeMoreQuestions making={shown.given.making} />}
    </PlaceChildPage>
  );
}

/** A skill they picked that has no question to practice with yet. */
export function GiveUnwritten({
  classId,
  classSubjectId,
  dueOn,
  forIds,
  making,
}: {
  classId: string;
  classSubjectId: string;
  dueOn?: string | null;
  forIds: readonly string[];
  making: NonNullable<ToGive["making"]>;
}) {
  const names = useGivenKindNames();

  return (
    <PlaceChildPage
      back={{
        href: getGivePath({
          classId,
          dueOn,
          make: "practice",
          personIds: forIds,
          subjectId: classSubjectId,
        }),
        label: names.practice,
      }}
      title={making.title}
    >
      <MakeFirstQuestions making={making} picture={making.picture ?? getKindPicture("practice")} />
    </PlaceChildPage>
  );
}
