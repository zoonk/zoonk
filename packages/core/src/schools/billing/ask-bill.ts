import "server-only";
import { askApi } from "../../follow-ups/ask-api";
import { type BillAnswer, type BillAsk, billAnswerSchema } from "./bill-ask";

const TIMEOUT_MS = 20_000;

/** Internal: whoever calls it checked the person. Throws when Stripe or the API doesn't answer. */
export async function askBill(input: BillAsk): Promise<BillAnswer> {
  return billAnswerSchema.parse(
    await askApi({ input, path: "school-billing", timeoutMs: TIMEOUT_MS }),
  );
}
