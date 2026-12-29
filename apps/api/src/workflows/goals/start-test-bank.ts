import { type BankRequest } from "@zoonk/core/skill-tests/question-bank";
import { startOnce } from "../_shared/run-token";
import { skillTestBankWorkflow } from "./skill-test-bank-workflow";

export function startTestBank(request: BankRequest, userId: string) {
  return startOnce(skillTestBankWorkflow, [{ ...request, userId }], `skill-test:${request.scope}`);
}
