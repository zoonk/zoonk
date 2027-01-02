import "server-only";
import { sendEmail } from "@zoonk/mailer";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { ADMIN_URL } from "@zoonk/utils/url";
import { type ContentPayment, readSpent } from "../../library/official-units/claim-writing";
import { takeTry } from "../access/daily-tries";
import { readSchoolFacts } from "../access/school-facts";
import { SCHOOLS_TEAM } from "../plans/ask-to-talk";
import { type ContentMark, listMarks } from "./content-limits";
import { findPlanTerms } from "./content-payment";

const TELL_AGAIN_MS = 30 * MS_PER_DAY;

const WHAT: Record<ContentMark["of"], string> = {
  month: "past what's usual for a month",
  trial: "half of what one trial may have",
  trials: "half of what all trials together may have this month",
  year: "past what's usual for 12 months",
};

const toDollars = (usd: number) => `$${Math.round(usd)}`;

async function tell({
  mark,
  name,
  spent,
  url,
}: {
  mark: ContentMark;
  name: string;
  spent: number;
  url: string;
}) {
  const { error } = await sendEmail({
    subject: `Schools: ${mark.of === "trials" ? "all trials" : name}, ${toDollars(spent)} of new lessons`,
    textBody: [
      `New lessons came to ${toDollars(spent)}, ${WHAT[mark.of]} (${toDollars(mark.limitUsd)}).`,
      mark.of === "trial" || mark.of === "trials"
        ? "At twice that, nothing new is written for them."
        : "Nothing stopped, and the school sees nothing of it.",
      "",
      url,
    ].join("\n"),
    to: SCHOOLS_TEAM,
  });

  if (error) {
    throw error;
  }
}

/**
 * Our team hears once in 30 days that a school had more written than usual, or that a trial, or all of them, is half
 * through what it may. Nobody at the school ever does.
 */
export async function tellContentUse(schoolId: string): Promise<void> {
  const now = new Date();
  const school = await readSchoolFacts(schoolId);
  const terms = school && (await findPlanTerms({ now, school }));

  if (!terms) {
    return;
  }

  for (const mark of listMarks({ now, terms })) {
    // oxlint-disable-next-line no-await-in-loop -- Two marks at most, and the first is usually far.
    const spent = await readSpent(mark);
    const whose = mark.of === "trials" ? "trials" : `${mark.of}:${terms.subscriptionId}`;

    if (
      spent >= mark.limitUsd &&
      // oxlint-disable-next-line no-await-in-loop -- As above.
      (await takeTry({ key: `school-content:${whose}`, lastsMs: TELL_AGAIN_MS, limit: 1 }))
    ) {
      const url = new URL(`/schools/${school.id}`, ADMIN_URL).toString();
      // oxlint-disable-next-line no-await-in-loop -- As above.
      const { error } = await safeAsync(() => tell({ mark, name: school.name, spent, url }));

      if (error) {
        reportFailure("Our team wasn't told of what a school had written", {
          error,
          key: school.id,
        });
      }
    }
  }
}

/** The stop itself, which only something broken reaches when a school pays. Once a day for each. */
export async function reportStopped({ payer, subscriptionId }: ContentPayment): Promise<void> {
  if (await takeTry({ key: `school-content-stopped:${subscriptionId ?? payer}`, limit: 1 })) {
    reportFailure("A school's new content stopped", {
      key: payer,
      tags: { "subscription.id": subscriptionId ?? "none" },
    });
  }
}
