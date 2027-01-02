import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { type CodeFor, sendCode, tryCode } from "./sent-code";

const WRONG_TRIES = 5;
const FOR_ONE_WAY = 5;
const FOR_ONE_PERSON = 10;

/** The code that was sent, or null when no more go today. */
async function send(asked: CodeFor): Promise<string | null> {
  const sent: string[] = [];

  const isSent = await sendCode(asked, async (code) => {
    sent.push(code);
  });

  return isSent ? (sent[0] ?? "on its way") : null;
}

async function guess(asked: CodeFor, code: string | null) {
  const wrong = code === "000000" ? "111111" : "000000";
  return Promise.all(Array.from({ length: WRONG_TRIES }, () => tryCode(asked, wrong)));
}

/** Another link or letter of the same person's. */
function forWay(owner: string): CodeFor {
  return { opens: randomUUID(), owner, what: "family-code" };
}

describe("codes sent to one person", () => {
  it("still go to them when whoever has another of their links used up its own", async () => {
    const owner = randomUUID();
    const [found, theirs] = [forWay(owner), forWay(owner)];

    for (let turn = 0; turn < FOR_ONE_WAY; turn += 1) {
      // oxlint-disable-next-line no-await-in-loop -- One code after another, as somebody guesses.
      const code = await send(found);

      expect(code).toMatch(/^\d{6}$/u);
      // oxlint-disable-next-line no-await-in-loop -- Each is tried out before the next is asked for.
      await expect(guess(found, code)).resolves.toContain("gone");
    }

    await expect(send(found)).resolves.toBeNull();

    const code = (await send(theirs)) ?? "";

    await expect(tryCode(found, code)).resolves.toBe("gone");
    await expect(tryCode(theirs, code)).resolves.toBe("right");
  });

  it("open nothing for another phone the same link goes to by now", async () => {
    const asked = forWay(randomUUID());
    const code = (await send(asked)) ?? "";

    await expect(tryCode({ ...asked, owner: randomUUID() }, code)).resolves.toBe("gone");
    await expect(tryCode(asked, code)).resolves.toBe("right");
  });

  it("are only so many in a day, however many links ask", async () => {
    const owner = randomUUID();

    const sent = await Promise.all(
      Array.from({ length: FOR_ONE_PERSON + 2 }, () => send(forWay(owner))),
    );

    expect(sent.filter((code) => code !== null)).toHaveLength(FOR_ONE_PERSON);
  });
});
