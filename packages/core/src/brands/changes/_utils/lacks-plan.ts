import "server-only";
import { prisma } from "@zoonk/db";
import { type CompanyEditor } from "../../../companies/get-company-editor";
import { type StoredChange } from "../../../content-fixes/contract";
import { isAlone } from "../../../teams/is-alone";
import { isInSetup } from "../../_utils/setup";
import { needsPlan } from "./submit-changes";

type LacksPlan = (changes: readonly StoredChange[]) => boolean;

/**
 * Whether some changes take a plan the company doesn't have. What a company's page says and shows never does. What a
 * company teaches its own people always does, unless one person is there alone.
 */
export async function readLacksPlan({
  organizationId,
  product,
  subscribed,
}: Pick<CompanyEditor, "organizationId" | "product" | "subscribed">): Promise<LacksPlan> {
  if (subscribed) {
    return () => false;
  }

  if (product === "teams") {
    const isFree = await isAlone(prisma, organizationId);
    return () => !isFree;
  }

  const inSetup = await isInSetup(organizationId);
  return (changes) => needsPlan(changes, { inSetup });
}
