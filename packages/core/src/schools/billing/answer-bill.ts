import "server-only";
import { type BillAnswer, type BillAsk } from "./bill-ask";
import { addLessons, openCardPage, renewAgain, stopRenewing } from "./change-card-plan";
import { openCheckout } from "./open-checkout";
import { readBill } from "./read-bill";
import { syncSchoolBill } from "./sync-card-plan";

function toAnswer(isDone: boolean): BillAnswer {
  return isDone ? {} : { problem: "notYours" };
}

/** For the API's internal route, whose caller already checked that this person handles the school's money. */
export async function answerBill(input: BillAsk): Promise<BillAnswer> {
  const { schoolId } = input;

  switch (input.ask) {
    case "addLessons": {
      const result = await addLessons(schoolId);
      return result === "done" ? {} : { problem: result };
    }

    case "cardPage": {
      const url = await openCardPage(schoolId);
      return url ? { url } : { problem: "notYours" };
    }

    case "checkout":
      return openCheckout(input);

    case "read":
      return { bill: await readBill(schoolId) };

    case "renewAgain": {
      const result = await renewAgain(schoolId);
      return result === "done" ? {} : { problem: result };
    }

    case "stop":
      return toAnswer(await stopRenewing(schoolId));

    case "sync":
      await syncSchoolBill(schoolId);
      return {};

    default:
      return input satisfies never;
  }
}
