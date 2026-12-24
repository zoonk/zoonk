import { FileTextIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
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
            action: t({
              description: "[button] Emails an invitation to one person.",
              message: "Invite",
            }),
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
