"use client";

import { useDueWords } from "@/components/given/day";
import { FaceLine } from "@/components/look/face-line";
import { toFacePerson } from "@/components/look/to-face-person";
import { listShortNames } from "@/components/people/short-names";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type TrainingPerson } from "./list-people";
import { TrainingPersonSheet } from "./training-person";

/** Under a face only what's theirs alone: the day everybody shares is under the training's name. */
function useDetail({ day, today }: { day: string | null; today: Date }) {
  const t = useExtracted();
  const toDue = useDueWords(today);
  const shared = day && toDue(new Date(day));

  const detailOf = (person: TrainingPerson): string | null => {
    if (person.kind === "covered") {
      return null;
    }

    if (person.excused) {
      return person.excused.isAway
        ? t({ description: "Beside a person's name: they're on leave.", message: "Away" })
        : t({
            description:
              "At the end of a course's row: the person doesn't need to take it for now.",
            message: "Excused",
          });
    }

    const own = person.dueOn && toDue(new Date(person.dueOn));
    return own === shared ? null : own;
  };

  return detailOf;
}

function getState(person: TrainingPerson): "done" | "underWay" | undefined {
  if (person.kind === "covered") {
    return "done";
  }

  return person.hasStarted ? "underWay" : undefined;
}

/** A press opens what can be done for that one person. */
export function TrainingFaces({
  company,
  day,
  isLine = false,
  people,
  runs,
  today,
  trainingId,
}: {
  company: string;
  /** The one under the training's name. */
  day: string | null;
  /** As many as fit on one, with a press for the rest. */
  isLine?: boolean;
  people: readonly TrainingPerson[];
  runs: boolean;
  today: Date;
  trainingId: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const labels = listShortNames(people);
  const detailOf = useDetail({ day, today });
  const opened = people.find(({ id }) => id === openId);

  const faces = people.map((person) => (
    <FaceWallPerson
      detail={detailOf(person)}
      key={person.id}
      label={labels.get(person.id)}
      open={{ onClick: () => setOpenId(person.id) }}
      person={toFacePerson(person)}
      state={getState(person)}
    />
  ));

  return (
    <>
      {isLine ? <FaceLine total={people.length}>{faces}</FaceLine> : <FaceWall>{faces}</FaceWall>}
      {opened && (
        <TrainingPersonSheet
          company={company}
          onClose={() => setOpenId(null)}
          person={opened}
          runs={runs}
          today={today}
          trainingId={trainingId}
        />
      )}
    </>
  );
}
