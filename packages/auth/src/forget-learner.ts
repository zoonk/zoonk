import { db } from "@zoonk/db";
import { anonymizeLearnerRecords, forgetCompanyPeople } from "@zoonk/db/anonymous-records";
import { leaveCompanies } from "./leave-companies";

/** Keeping a long-time learner's anonymous records copies all their answers, past the default. */
const ANONYMIZE_TIMEOUT_MS = 60_000;

/** The one write that takes an account out of everything kept after it. */
export function forgetLearner({ email, userId }: { email: string; userId: string }): Promise<void> {
  return db.transaction(
    async (transaction) => {
      await anonymizeLearnerRecords({ emails: [email], transaction, userIds: [userId] });
      // Last, since it holds up whoever else is changing a company of theirs until this write ends.
      await leaveCompanies(transaction, userId);
      await forgetCompanyPeople(transaction, [userId]);
    },
    { timeoutMs: ANONYMIZE_TIMEOUT_MS },
  );
}
