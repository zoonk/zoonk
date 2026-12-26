import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { vi } from "vitest";
import { runTeamsCapability } from "../access/run-teams-capability";
import { closeCompany, openAgain } from "../data/close-company";
import { listBillPages } from "../money/change-plan";
import { seeAi, seeBill } from "../money/see-bill";
import { openTeamsCheckout } from "../money/teams-checkout";
import { signedInAs } from "./sign-in";

/** Nobody presses two things at the same moment. */
const passMinute = () => vi.setSystemTime(Date.now() + MS_PER_MINUTE);

/** What its owner reads and presses. */
export function makeOwner({
  company,
  organizationId,
  ownerId,
}: {
  company: string;
  organizationId: string;
  ownerId: string;
}) {
  /** Where "Add a card" leads. */
  const openPage = async (): Promise<string | null> => {
    const answer = await openTeamsCheckout({
      email: "owner@zoonk.test",
      locale: "en",
      organizationId,
      words: "$5 for each person",
    });

    return answer.status === "done" ? (answer.returnTo ?? null) : null;
  };

  return {
    /** Whether "Add a card" opens a page to pay on now. */
    canPay: async () => (await openPage()) !== null,
    close: () => {
      passMinute();
      return signedInAs(ownerId, () => closeCompany(company));
    },
    open: () => {
      passMinute();

      return signedInAs(ownerId, () =>
        runTeamsCapability({ capability: openAgain, company, sent: {} }),
      );
    },
    openPage,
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
    /** Stripe's own pages of each month. */
    readPages: () => signedInAs(ownerId, () => listBillPages(company)),
  };
}
