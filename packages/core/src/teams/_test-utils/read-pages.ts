import { runTeamsCapability } from "../access/run-teams-capability";
import { seeAi, seeBill } from "../money/see-bill";
import { signedInAs } from "./sign-in";

/** What its owner reads. */
export function makeReads(ownerId: string, company: string) {
  return {
    readAi: async () => {
      const answer = await signedInAs(ownerId, () =>
        runTeamsCapability({ capability: seeAi, company, sent: {} }),
      );

      return seeAi.output.parse(answer.status === "ready" ? answer.data : null);
    },
    readBill: async () => {
      const answer = await signedInAs(ownerId, () =>
        runTeamsCapability({ capability: seeBill, company, sent: {} }),
      );

      return seeBill.output.parse(answer.status === "ready" ? answer.data : null);
    },
  };
}
