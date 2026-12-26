import { vi } from "vitest";
import { type BillAsk, billAnswerSchema } from "../schools/billing/bill-ask";

/** The API's answer without its request: `vi.mock("./ask-bill", () => import(…))`. */
export const askBill = vi.fn(async (input: BillAsk) => {
  const { answerBill } = await import("../schools/billing/answer-bill");
  return billAnswerSchema.parse(await answerBill(input));
});
