import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { signWithPasskey } from "@zoonk/auth/passkeys/passkey-browser";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";

type Asking = { options: PasskeyApprovalOptions };

function isAsking(started: unknown): started is Asking {
  return typeof started === "object" && started !== null && "options" in started;
}

/**
 * A decision one of the person's passkeys approves: `start` asks the server what to sign, the
 * browser signs it and `decide` sends it back. Null when they left the page meanwhile.
 */
export async function decideWithPasskey<Started, Decided>({
  decide,
  start,
}: {
  decide: (approval: PasskeyAssertion) => Promise<Decided>;
  start: () => Promise<Started>;
}): Promise<Decided | Exclude<Started, Asking> | "notSigned" | null> {
  const started = await untilNavigation(start());

  if (started === LEFT) {
    return null;
  }

  if (!isAsking(started)) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- TypeScript can't narrow a type parameter by exclusion.
    return started as Exclude<Started, Asking>;
  }

  const approval = await untilNavigation(signWithPasskey(started.options));

  if (approval === LEFT) {
    return null;
  }

  return approval ? decide(approval) : "notSigned";
}
