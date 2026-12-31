"use client";

import { useDayWords } from "@/components/given/day";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type TrainingPerson } from "./list-people";
import { TrainingPersonSheet } from "./training-person";

/** Two people called Ivy are told apart by their whole names. */
function useLabels(people: readonly TrainingPerson[]): (person: TrainingPerson) => string {
  const count = Map.groupBy(people, ({ name }) => getFirstName(name));

  return ({ name }) => {
    const first = getFirstName(name);
    return (count.get(first)?.length ?? 0) > 1 ? name : first;
  };
}

/** Under a face only what's theirs alone: the day everybody shares is under the training's name. */
function useDetail({ day, today }: { day: string | null; today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);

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

    const { dueOn } = person;
    return dueOn && dueOn !== day && new Date(dueOn) >= today ? words(new Date(dueOn)) : null;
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
  people,
  runs,
  today,
  trainingId,
}: {
  company: string;
  /** The one under the training's name. */
  day: string | null;
  people: readonly TrainingPerson[];
  runs: boolean;
  today: Date;
  trainingId: string;
}) {
  const [openId, setOpenId] = useState<string | null>(null);
  const labelOf = useLabels(people);
  const detailOf = useDetail({ day, today });
  const opened = people.find(({ id }) => id === openId);

  return (
    <>
      <FaceWall>
        {people.map((person) => (
          <FaceWallPerson
            detail={detailOf(person)}
            key={person.id}
            label={labelOf(person)}
            open={{ onClick: () => setOpenId(person.id) }}
            person={person}
            state={getState(person)}
          />
        ))}
      </FaceWall>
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
