import { sha256 } from "@zoonk/utils/sha256";
import { COMPANY_SEES, ONLY_PERSON_SEES } from "../what-company-sees";

/**
 * The list itself and the company's own line, whatever language it's in. When either changes, everybody reads
 * it again.
 */
export function getNoticeVersion(line: string | null): string {
  return sha256(JSON.stringify([COMPANY_SEES, ONLY_PERSON_SEES, line]));
}
