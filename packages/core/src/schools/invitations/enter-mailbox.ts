import "server-only";
import { signInProvenEmail } from "@zoonk/auth/proven-email-session";
import { sendSecondStepCode } from "@zoonk/auth/school-emails";
import { headers } from "next/headers";
import { type CodeFor, sendCode, tryCode } from "../access/sent-code";
import { readAccount } from "../access/signed-in-adult";
import { type Invitation } from "./find-invitation";
import { readInvitedName } from "./invited-name";
import { type Adult } from "./join-person";
import { findAccountId } from "./read-accounts-outside";

/** Whoever is signed in, unless the link in an email shows that somebody else is at this computer now. */
export async function keepOwner({
  adult,
  mailbox,
}: {
  adult: Adult | null;
  mailbox: string | null;
}): Promise<Adult | null> {
  if (!adult || mailbox === null) {
    return adult;
  }

  const { email } = await readAccount();
  return email.toLowerCase() === mailbox ? adult : null;
}

type Entered =
  | { adult: Adult; status: "entered" }
  | { sentTo: string; status: "codeNeeded" }
  | { status: "codeGone" | "codeWrong" | "signedOut" | "tooMany" };

/** An address with an account is asked for a code: what's in it was theirs before, and an email gets forwarded. */
async function proveAccount({
  code,
  keyId,
  mailbox,
}: {
  code: string | null;
  keyId: string;
  mailbox: string;
}): Promise<Exclude<Entered, { status: "entered" }> | null> {
  const accountId = await findAccountId(mailbox);

  if (accountId === null) {
    return null;
  }

  const asked: CodeFor = { opens: keyId, owner: accountId, what: "invited-account" };

  if (code === null) {
    const isSent = await sendCode(asked, (made) =>
      sendSecondStepCode({ code: made, email: mailbox }),
    );

    return isSent ? { sentTo: mailbox, status: "codeNeeded" } : { status: "tooMany" };
  }

  const tried = await tryCode(asked, code);
  return tried === "right" ? null : { status: tried === "gone" ? "codeGone" : "codeWrong" };
}

/** Signs in whoever holds the link we emailed, so nobody types an address or a name we know. */
export async function enterMailbox({
  code,
  invitation: { keyId, mailbox, personId, schoolId },
}: {
  code: string | null;
  invitation: Invitation;
}): Promise<Entered> {
  if (mailbox === null) {
    return { status: "signedOut" };
  }

  const refused = await proveAccount({ code, keyId, mailbox });

  if (refused) {
    return refused;
  }

  const session = await signInProvenEmail({
    email: mailbox,
    headers: await headers(),
    name: await readInvitedName({ personId, schoolId }),
  });

  return { adult: { ...session, kind: "adult", places: [] }, status: "entered" };
}
