import "server-only";
import { auth } from "@zoonk/auth";
import { BRANDS_CLI_CLIENT_ID } from "@zoonk/auth/brand-access-contract";
import { and, prisma } from "@zoonk/db";
import { headers } from "next/headers";
import { getSession } from "../users/get-session";
import { isStaffAccount } from "./staff-account";

/** The provider's codes are capital letters and digits; its check accepts them in any case and with separators. */
function toProviderUserCode(userCode: string): string {
  return userCode.replaceAll(/[^a-z0-9]/giu, "").toUpperCase();
}

/** Whose data a command line asks for: a person's companies, or, for staff, Zoonk's own. */
export type CliLoginAccess = "companies" | "staff";

/**
 * Approves or denies a CLI login the signed-in person already claimed with the provider's
 * rate-limited check (`GET /device`), so this never looks up a code anyone else could be waiting on.
 * `shown` is the access the page described. A login that asks for the other one isn't approved:
 * `differs` names it, for the page to describe before the person decides.
 * A login that asks for any staff scope needs a staff account: without one it's denied instead, so
 * the CLI stops waiting rather than getting a token every staff route refuses.
 */
export async function decideCliLogin({
  decision,
  shown,
  userCode,
}: {
  decision: "approve" | "deny";
  shown: CliLoginAccess;
  userCode: string;
}): Promise<
  | { status: "approved" | "denied" | "needsStaff" | "notFound" | "unauthorized" }
  | { access: CliLoginAccess; status: "differs" }
> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const [login, user] = await Promise.all([
    prisma.orm.public.DeviceCode.where((row) =>
      and(
        row.expiresAt.gt(new Date()),
        row.status.eq("pending"),
        row.userCode.eq(toProviderUserCode(userCode)),
        row.userId.eq(session.user.id),
      ),
    )
      .select("oauthClientId", "scope", "userCode")
      .first(),
    prisma.orm.public.User.where({ id: session.user.id }).select("banned", "role").first(),
  ]);

  if (!user) {
    return { status: "unauthorized" };
  }

  if (!login) {
    return { status: "notFound" };
  }

  const access = login.oauthClientId === BRANDS_CLI_CLIENT_ID ? "companies" : "staff";
  const needsStaff = access === "staff" && !isStaffAccount(user);

  const request = { body: { userCode: login.userCode }, headers: await headers() };

  if (decision === "deny" || needsStaff) {
    await auth.api.deviceDeny(request);
    return { status: needsStaff ? "needsStaff" : "denied" };
  }

  if (access !== shown) {
    return { access, status: "differs" };
  }

  await auth.api.deviceApprove(request);
  return { status: "approved" };
}
