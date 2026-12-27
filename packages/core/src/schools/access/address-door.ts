import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { after } from "next/server";
import { digestSecret } from "./seal";
import { type CodeFor, returnCode, sendCode, tryCode } from "./sent-code";

/**
 * A way in for whoever types the address their school wrote for them. Nobody may learn from this which addresses a
 * school has, so what's answered is worked out before anything is looked up: every address gets a code of its own to
 * guess at, the same count of tries, and the same words. Whose it is is read after the answer left.
 */
export type TypedAddress = {
  address: string;
  /** One for each time somebody starts, so whoever else types this address never uses up their code. */
  attemptId: string;
};

/** A code asked for at one never opens the other. */
type Door = "family-door" | "student-door";

type AtDoor = Pick<TypedAddress, "attemptId"> & {
  /** What was typed, in each way it can be read. */
  addresses: readonly string[];
  door: Door;
};

const codeFor = ({ address, attemptId, door }: TypedAddress & { door: Door }): CodeFor => ({
  opens: attemptId,
  owner: digestSecret(`${door}:${address}`),
  what: door,
});

/** `sent` says only that whoever has this address at a school gets a code. */
export async function askAtDoor({
  addresses,
  attemptId,
  door,
  send,
}: AtDoor & {
  /** Finds whose it is, if anybody's, and writes to them. */
  send: (to: { address: string; code: string }) => Promise<void>;
}): Promise<{ status: "sent" | "tooMany" }> {
  const asked = await Promise.all(
    addresses.map((address) =>
      sendCode(codeFor({ address, attemptId, door }), async (code) => {
        after(async () => {
          const { error } = await safeAsync(() => send({ address, code }));

          if (error) {
            reportFailure("A code asked for by address never left", { error, key: door });
          }
        });
      }),
    ),
  );

  return { status: asked.includes(true) ? "sent" : "tooMany" };
}

/** The address a right code proved. */
export async function tryAtDoor({
  addresses,
  attemptId,
  code,
  door,
}: AtDoor & { code: string }): Promise<
  { address: string; status: "right" } | { status: "gone" | "wrong" }
> {
  const tried = await Promise.all(
    addresses.map(async (address) => ({
      address,
      status: await tryCode(codeFor({ address, attemptId, door }), code),
    })),
  );

  const right = tried.find(({ status }) => status === "right");

  if (right) {
    return { address: right.address, status: "right" };
  }

  return { status: tried.some(({ status }) => status === "wrong") ? "wrong" : "gone" };
}

/** A right one that only led to a question is typed again with its answer. */
export function returnToDoor({
  code,
  ...typed
}: TypedAddress & { code: string; door: Door }): Promise<void> {
  return returnCode(codeFor(typed), code);
}
