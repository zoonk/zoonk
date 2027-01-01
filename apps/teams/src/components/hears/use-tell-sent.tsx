"use client";

import { useCompany } from "@/components/app/company-context";
import { getCompanyPath } from "@/lib/company-paths";
import { runsCompany } from "@/lib/places";
import { type Hears } from "@zoonk/core/teams/messages/who-hears";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useLeavesAt } from "./use-leaves-at";

/** After something was sent: who gets it and when. */
export function useTellSent(company: string) {
  const t = useExtracted();
  const router = useRouter();
  const toLeavesAt = useLeavesAt();

  const mine = useCompany()?.current;
  const runs = mine !== undefined && runsCompany(mine);

  const toAction = (leavesAt: Date | null) =>
    leavesAt && runs
      ? {
          label: t({
            description:
              "A button beside when an email leaves. Opens the days and hours a company works.",
            message: "Work hours",
          }),
          onClick: () => router.push(getCompanyPath(company, "/settings/hours")),
        }
      : undefined;

  return (sent: string, { leavesAt, people }: Hears) => {
    const lines = [
      sent,
      leavesAt &&
        t({
          description:
            "After something was given or written to people of a company, outside their work hours. {when} is “Monday at 9:00 AM” or “today at 9:00 AM”, with any word your language needs before a day.",
          message: "{count, plural, one {The email leaves {when}} other {The emails leave {when}}}",
          values: { count: people, when: toLeavesAt(leavesAt) },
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
      toAction(leavesAt),
    );
  };
}
