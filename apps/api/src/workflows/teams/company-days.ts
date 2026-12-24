import { repeatUntil } from "../_shared/repeat-until";
import { settle } from "../_shared/workflow-report";
import {
  giveTodayStep,
  listTeamsCompaniesStep,
  movePeopleTodayStep,
} from "./steps/company-day-steps";

/** More lots than any company has. */
const MAX_LOTS = 200;

async function startDay(organizationId: string): Promise<void> {
  await repeatUntil<boolean>({
    done: (more) => !more,
    run: () => movePeopleTodayStep(organizationId),
    times: MAX_LOTS,
  });

  await repeatUntil<string | null>({
    done: (after) => after === null,
    run: (after) => giveTodayStep({ after: after ?? null, organizationId }),
    times: MAX_LOTS,
  });
}

/** First days, last days, leaves that ended and next year's rounds, in every company. One's failure leaves the others. */
export async function startCompanyDays(): Promise<void> {
  const companies = await listTeamsCompaniesStep();

  await settle(
    "teamsCompanyDays",
    companies.map((organizationId) => startDay(organizationId)),
  );
}
