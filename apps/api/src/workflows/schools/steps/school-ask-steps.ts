import { sendSchoolAsk } from "@zoonk/auth/school-ask-email";
import { readHelperAddress } from "@zoonk/core/schools/safety/helper-address";
import {
  type HelperToTell,
  planHelpersToTell,
  takeHelpersToTell,
} from "@zoonk/core/schools/safety/tell-helpers";
import { SCHOOLS_URL } from "@zoonk/utils/url";

type Ask = { rowId: string; schoolId: string };

export async function takeSchoolAsksStep(): Promise<Ask[]> {
  "use step";

  const taken = await takeHelpersToTell(new Date());
  return taken.map(({ rowId, schoolId }) => ({ rowId, schoolId }));
}

/** Ids alone go in and out, since a run's log keeps both. */
export async function planSchoolAskStep(work: Ask): Promise<HelperToTell[]> {
  "use step";

  return planHelpersToTell({ now: new Date(), work });
}

export async function sendSchoolAskStep(helper: HelperToTell): Promise<void> {
  "use step";

  const address = await readHelperAddress(helper);

  if (address) {
    await sendSchoolAsk({ ...address, url: `${SCHOOLS_URL}/asks?school=${helper.schoolId}` });
  }
}
