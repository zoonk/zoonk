import { getOwnTownPath } from "@/lib/town-paths";
import { ClipboardClockIcon, FileTextIcon, LandmarkIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
              description: "[open-action] Opens what waits for someone.",
              message: "Open",
            }),
            end: String(count),
            href: "/plans",
            icon: FileTextIcon,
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
            icon: UserPlusIcon,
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
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      end: null,
      href: getOwnTownPath(id),
      icon: LandmarkIcon,
      quantity: null,
      title: t("Is your school part of {town}?", { town: townName }),
    }));
}

export function useDrawLate() {
  const t = useExtracted();

  return ({ id, late }: WaitingSchool): DrawnLine[] =>
    [...Map.groupBy(late, ({ by }) => by)].map(([name, own]) => ({
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      end: nameSome([...new Set(own.map(({ className }) => className))]),
      href: `/today/late?school=${id}`,
      icon: ClipboardClockIcon,
      quantity: null,
      title: t({
        description:
          "Attendance or tests that arrived from a teacher's phone after they stopped working with the class. {name} is that teacher.",
        message: "Sent after {name}’s last day",
        values: { name },
      }),
    }));
}
