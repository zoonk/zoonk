import { createHash } from "node:crypto";
import { COMPANY_SEES, ONLY_PERSON_SEES } from "../what-company-sees";

/**
 * Which version of what a company sees somebody read: the list itself and the company's own line, whatever
 * language it's in. When either changes, everybody reads it again.
 */
export function getNoticeVersion(line: string | null): string {
  return createHash("sha256")
    .update(JSON.stringify([COMPANY_SEES, ONLY_PERSON_SEES, line]))
    .digest("hex");
}
