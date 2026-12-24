import "server-only";
import { type ContractFile, readContractFile } from "../../contracts/contract-file";
import { askSchool } from "../access/run-school-capability";
import { seeContract } from "./see-contract";

export async function getSchoolContract({ schoolId }: { schoolId: string }) {
  "use cache: private";

  return askSchool(seeContract, { schoolId });
}

/** The signed contract or one of its invoices, by its id, for somebody who can see that contract. */
export async function getSchoolContractFile({
  id,
  schoolId,
}: {
  id: string;
  schoolId: string;
}): Promise<ContractFile | null> {
  const answer = await askSchool(seeContract, { schoolId });
  const contract = answer.status === "ready" ? answer.data.contract : null;
  const isTheirs = contract?.id === id || contract?.payments.some((payment) => payment.id === id);
  return isTheirs ? readContractFile(id) : null;
}
