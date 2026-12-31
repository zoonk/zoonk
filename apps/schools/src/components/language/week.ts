import { type LanguageWeeks } from "@zoonk/core/schools/language/language-weeks";

export type Week = LanguageWeeks["weeks"][number];
export type WeekStudent = Week["students"][number];

export function weeklyShare({ minutes, target }: Pick<WeekStudent, "minutes" | "target">) {
  return target > 0 ? Math.min(1, minutes / target) : undefined;
}

export function classProgress({ students }: Week) {
  const given = students.filter((student) => student.target > 0);

  return {
    count: given.length,
    done: given.filter((student) => student.minutes >= student.target).length,
  };
}

export function weekRows(weeks: Week[], heading: string, column: (week: Week) => string) {
  const ordered = weeks.toReversed();

  const people = new Map(
    weeks.flatMap((week) =>
      week.students.map((student) => [student.personId, student.name.full] as const),
    ),
  );

  const minutes = ordered.map(
    (week) => new Map(week.students.map((student) => [student.personId, String(student.minutes)])),
  );

  return [
    [heading, ...ordered.map((week) => column(week))],
    ...[...people].map(([id, name]) => [name, ...minutes.map((rows) => rows.get(id) ?? "")]),
  ];
}
