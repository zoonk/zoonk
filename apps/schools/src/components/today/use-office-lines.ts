import { PLANS_TO_READ_PATH } from "@/lib/library-paths";
import { getFamiliesWaitingPath } from "@/lib/school-paths";
import { getOwnTownPath } from "@/lib/town-paths";
import { useExtracted, useFormatter } from "next-intl";
import { nameSome } from "./name-some";
import { type DrawnLine, type WaitingSchool } from "./use-waiting-lines";

export function useDrawPlans() {
  const t = useExtracted();

  return ({ plansToRead: count }: WaitingSchool): DrawnLine[] =>
    count === 0
      ? []
      : [
          {
            action: t({
              description: "On a button. Opens the teachers' plans somebody has to read.",
              message: "Read them",
            }),
            end: String(count),
            href: PLANS_TO_READ_PATH,
            quantity: t("{count, plural, one {# lesson plan} other {# lesson plans}}", { count }),
            title: t("Plans to read"),
          },
        ];
}

export function useDrawJoinAsks() {
  const t = useExtracted();

  return ({ joinAsks }: WaitingSchool): DrawnLine[] => {
    const [first] = joinAsks;

    return first
      ? [
          {
            action: t({ description: "Emails an invitation to one person.", message: "Invite" }),
            end: joinAsks.length > 1 ? String(joinAsks.length) : null,
            href: joinAsks.length > 1 ? "/people/invite" : `/people/invite?ask=${first.id}`,
            quantity: null,
            title:
              joinAsks.length > 1
                ? t("{count, plural, one {# person says} other {# people say}} they work here", {
                    count: joinAsks.length,
                  })
                : t("{name} says they work here", { name: first.name }),
          },
        ]
      : [];
  };
}

export function useDrawTownAsks() {
  const t = useExtracted();

  return ({ id, townAsks }: WaitingSchool): DrawnLine[] =>
    townAsks.map(({ townName }) => ({
      action: t({
        description: "[button] Opens a question to answer yes or no.",
        message: "Answer",
      }),
      end: null,
      href: getOwnTownPath(id),
      quantity: null,
      title: t("Is your school part of {town}?", { town: townName }),
    }));
}

export function useDrawLate() {
  const t = useExtracted();

  return ({ id, late }: WaitingSchool): DrawnLine[] =>
    [...Map.groupBy(late, ({ by }) => by)].map(([name, own]) => ({
      action: t({ description: "On a button. Opens one thing that waits.", message: "See it" }),
      end: nameSome([...new Set(own.map(({ className }) => className))]),
      href: `/today/late?school=${id}`,
      quantity: null,
      title: t({
        description:
          "Attendance or tests that arrived from a teacher's phone after they stopped working with the class. {name} is that teacher.",
        message: "Sent after {name}’s last day",
        values: { name },
      }),
    }));
}

/** A family that waits: which one, on whom and since when, or how many there are. */
export function useDrawFamilies() {
  const t = useExtracted();
  const format = useFormatter();

  return ({ families: { count, only }, id }: WaitingSchool): DrawnLine[] => {
    if (count === 0) {
      return [];
    }

    return only
      ? [
          {
            action: t({
              description: "[button] Opens what a family wrote.",
              message: "Read the message",
            }),
            // Nobody but whoever they wrote to opens it, and the list has a way to remind them.
            end: only.isMine
              ? null
              : t({
                  description:
                    "Under a family that wrote. {name} is who they wrote to, who didn't open it yet.",
                  message: "To {name}",
                  values: { name: only.to },
                }),
            href: only.isMine ? `/messages/${only.id}` : getFamiliesWaitingPath(id),
            quantity: null,
            title: t({
              description:
                "A child's family wrote to the school. {names} is the child, or several of one family.",
              message: "{names}’s family wrote",
              values: { names: format.list(only.children) },
            }),
          },
        ]
      : [
          {
            action: t({
              description: "On a button. Opens several that wait, such as families or students.",
              message: "See them",
            }),
            end: String(count),
            href: getFamiliesWaitingPath(id),
            quantity: t("{count, plural, one {# family} other {# families}}", { count }),
            title: t({
              description: "Families who wrote to the school or asked for something.",
              message: "Waiting for an answer",
            }),
          },
        ];
  };
}
