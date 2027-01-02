import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { safeAsync } from "@zoonk/utils/error";
import { ADMIN_URL } from "@zoonk/utils/url";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { contractProposalSchema, writeProposal } from "../../contracts/contract-proposal";
import { CONTRACT_PLANS } from "../../contracts/contract-terms";
import { getStaffActor } from "../../staff/get-staff-actor";
import { type StaffResult } from "../../staff/read";
import { type SchoolCustomer } from "./customer-row";
import { findSigner } from "./give-school-plan";
import { searchCustomers } from "./list-customers";

const proposalSchema = contractProposalSchema.extend({
  schoolId: uuidSchema(),
  terms: contractProposalSchema.shape.terms.refine(
    ({ plan }) => CONTRACT_PLANS.schools.some((one) => one === plan),
    { error: `One of ${CONTRACT_PLANS.schools.join(", ")}`, path: ["plan"] },
  ),
});

const MOST_LISTED = 50;

/** Schools and networks by name, with what each needs from us, for the staff command line. */
export async function findSchoolCustomers(
  search: string | null,
): Promise<StaffResult<{ schools: SchoolCustomer[] }>> {
  const actor = await getStaffActor();

  if (actor.status !== "ready") {
    return { status: actor.status === "unauthorized" ? "unauthorized" : "forbidden" };
  }

  const { customers } = await searchCustomers({
    limit: MOST_LISTED,
    offset: 0,
    search: search ?? undefined,
    view: search ? "all" : "todo",
  });

  return { schools: customers, status: "ready" };
}

/**
 * The same plan as Admin's form, written in the command line. It answers with that form filled in, which a
 * person opens and signs with their passkey: a login on a machine gives no plan by itself.
 */
export async function proposeSchoolPlan(
  readBody: () => Promise<unknown>,
): Promise<StaffResult<{ approveUrl: string }>> {
  const actor = await getStaffActor(STAFF_PROPOSE_SCOPE);

  if (actor.status !== "ready") {
    return { status: actor.status === "unauthorized" ? "unauthorized" : "forbidden" };
  }

  const { data: body, error } = await safeAsync(readBody);

  if (error) {
    return { message: "The body isn't JSON.", status: "invalid" };
  }

  const parsed = proposalSchema.safeParse(body);

  if (!parsed.success) {
    return { message: z.prettifyError(parsed.error), status: "invalid" };
  }

  const { schoolId, ...proposal } = parsed.data;
  const signer = await findSigner(schoolId);

  if (!signer) {
    return { message: "No school or network has that id.", status: "notFound" };
  }

  const url = new URL(`/schools/${schoolId}`, ADMIN_URL);
  url.searchParams.set("give", writeProposal(proposal));
  return { approveUrl: url.toString(), status: "ready" };
}
