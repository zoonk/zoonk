"use client";

import { useCompany } from "@/components/app/company-context";
import { useNames } from "@/components/people/list-notes";
import { getCompanyPath } from "@/lib/company-paths";
import { runsCompany } from "@/lib/places";
import { type Hears } from "@zoonk/core/teams/messages/who-hears";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useLeavesAt } from "./use-leaves-at";

/** After something was sent: who gets it and when, and by name whoever nothing we write reaches. */
export function useTellSent(company: string) {
  const t = useExtracted();
  const router = useRouter();
  const toLeavesAt = useLeavesAt();
  const toNames = useNames();

  const mine = useCompany()?.current;
  const runs = mine !== undefined && runsCompany(mine);

  const goTo = (path: string) => () => router.push(getCompanyPath(company, path));

  const toAction = ({ leavesAt, without }: Pick<Hears, "leavesAt" | "without">) => {
    if (without.length > 0) {
      return { label: t("Send a link"), onClick: goTo("/people/link") };
    }

    return leavesAt && runs
      ? {
          label: t({
            description:
              "A button beside when an email leaves. Opens the days and hours a company works.",
            message: "Work hours",
          }),
          onClick: goTo("/settings/hours"),
        }
      : undefined;
  };

  return (sent: string | null, { leavesAt, people, without }: Hears) => {
    const lines = [
      people > 0 && sent,
      people > 0 &&
        leavesAt &&
        t({
          description:
            "After something was given or written to people of a company, outside their work hours. {when} is a weekday with a time, such as “Monday at 9:00 AM”, with no preposition.",
          message: "{count, plural, one {The email leaves {when}} other {The emails leave {when}}}",
          values: { count: people, when: toLeavesAt(leavesAt) },
        }),
      without.length > 0 &&
        t({
          description:
            "After something was given or written to people of a company. {names} are the ones nothing we write reaches.",
          message: "No email here: {names}",
          values: { names: toNames(without) },
        }),
    ].filter(Boolean);

    showSuccessToast(
      <span className="flex flex-col gap-1">
        {lines.map((line, index) => (
          <span className={index > 0 ? "text-muted-foreground" : undefined} key={line || ""}>
            {line}
          </span>
        ))}
      </span>,
      toAction({ leavesAt, without }),
    );
  };
}
