import { toFacePerson } from "@/components/look/to-face-person";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useDueWords } from "./day";

const FACE_SIZE = 22;

/** Who gave it, and the day it's for. */
export function GivenLine({
  dueOn,
  givenBy,
  today,
}: Pick<TodayItem, "dueOn" | "givenBy"> & { today: Date }) {
  const t = useExtracted();
  const toDay = useDueWords(today);

  if (!givenBy) {
    return (
      dueOn &&
      t({
        description:
          "The day something is for, over its title. {day} is “today”, a weekday such as “Friday” or a date such as “January 15”.",
        message: "By {day}",
        values: { day: toDay(dueOn, "sentence") },
      })
    );
  }

  const name = getFirstName(givenBy.name);
  const isToday = dueOn !== null && dueOn <= today;

  return (
    <span className="inline-flex items-center gap-2">
      <PersonFace isNamed person={toFacePerson(givenBy)} size={FACE_SIZE} />
      {isToday
        ? t({
            description:
              "Under a course somebody has to finish today. {name} is the coworker who gave it to them.",
            message: "From {name}, for today",
            values: { name },
          })
        : t({
            description:
              "Under a course: the coworker who gave it, and the day it's for, such as “From Leo, by Wednesday” or “From Leo, by today”.",
            message: "{hasDay, select, yes {From {name}, by {day}} other {From {name}}}",
            values: {
              day: dueOn ? toDay(dueOn, "sentence") : "",
              hasDay: dueOn ? "yes" : "no",
              name,
            },
          })}
    </span>
  );
}
