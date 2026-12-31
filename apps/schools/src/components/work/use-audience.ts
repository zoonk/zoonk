import { type ToGive } from "@zoonk/core/schools/work/get-to-give";
import { useExtracted, useFormatter } from "next-intl";

export type GivenTo = Pick<ToGive, "className" | "isForAll" | "students">;

/** The students something is for, by enrollment. Null is everybody, and whoever joins the class later. */
export type Audience = string[] | null;

/** As many as are said by name before the rest is a number. */
const NAMED = 2;

/** Everybody picked one by one is the class. */
export function toAudience({ ids, students }: { ids: string[] } & Pick<GivenTo, "students">) {
  return ids.length === students.length ? null : ids;
}

/** Whom it's for, on its field and on the button that gives it. */
export function useAudienceWords({ className, isForAll, students }: GivenTo) {
  const t = useExtracted();
  const format = useFormatter();

  const everybody = isForAll
    ? t({
        description: "The whole class. {name} is its name, such as 6A.",
        message: "All of {name}",
        values: { name: className },
      })
    : t({
        description:
          "In a class of several grades, everyone but the ones who are too young for this.",
        message: "Older students",
      });

  const nameField = (audience: Audience): string => {
    if (audience === null) {
      return everybody;
    }

    const names = students
      .filter(({ enrollmentId }) => audience.includes(enrollmentId))
      .map(({ name }) => name.short);

    if (names.length <= NAMED) {
      return format.list(names);
    }

    // Leaving two out of 26 is about the two, and picking four about the four.
    return names.length > students.length / 2
      ? t({
          description: "How many of a class something is for, such as 24 of 26.",
          message: "{count, number} of {of, number}",
          values: { count: names.length, of: students.length },
        })
      : t({
          description: "Whom work is for. {names} is two first names, and more is never one.",
          message: "{names} and {more, number} more",
          values: { more: names.length - NAMED, names: names.slice(0, NAMED).join(", ") },
        });
  };

  const nameButton = (audience: Audience): string => {
    if (audience === null && isForAll) {
      return t({
        description: "[button] Gives work to a class. {name} is the class, such as 6A.",
        message: "Give it to {name}",
        values: { name: className },
      });
    }

    const [only, ...others] = audience ?? students.map(({ enrollmentId }) => enrollmentId);
    const lone = others.length === 0 && students.find(({ enrollmentId }) => enrollmentId === only);

    return lone
      ? t({
          description: "[button] Gives work to one student. {name} is their first name.",
          message: "Give it to {name}",
          values: { name: lone.name.short },
        })
      : t("Give it to {count, number} students", { count: others.length + 1 });
  };

  return { everybody, nameButton, nameField };
}
