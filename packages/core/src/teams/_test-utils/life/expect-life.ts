import { readFileSync } from "node:fs";
import { safeAsync } from "@zoonk/utils/error";
import { type Outside } from "./life";
import { type Script, type Unwritten, live } from "./live";
import { type Step, nameStep } from "./make-life";

/** How many shorter lives it tries before it says what it has. */
const MOST_TRIES = 120;

const failure = async (
  script: Script | Unwritten,
  given: { outside: Outside; written?: Step[] },
): Promise<string | null> => (await safeAsync(() => live(script, given))).error?.message ?? null;

/** Leaves out a half, then a quarter, then one step at a time, for as long as something still fails. */
async function shorten(
  script: Script,
  { said, outside }: { said: string; outside: Outside },
): Promise<{ said: string; steps: Step[] }> {
  let tries = 0;
  let found = { said, steps: script.steps };
  let size = Math.ceil(found.steps.length / 2);

  while (size >= 1 && tries < MOST_TRIES) {
    let isShorter = false;

    for (let from = 0; from < found.steps.length && tries < MOST_TRIES;) {
      const steps = found.steps.toSpliced(from, size);
      tries += 1;
      // oxlint-disable-next-line no-await-in-loop -- Each starts from the shortest so far.
      const still = steps.length > 0 ? await failure({ ...script, steps }, { outside }) : null;

      if (still) {
        found = { said: still, steps };
        isShorter = true;
      } else {
        from += size;
      }
    }

    if (size === 1 && !isShorter) {
      break;
    }

    size = Math.max(1, Math.floor(size / 2));
  }

  return found;
}

export async function expectLife(
  { name, script: given }: { name: string; script: Script | Unwritten },
  outside: Outside,
): Promise<void> {
  // A life written by hand, to try what a failure's shortest one does without a step or with another day.
  const script = process.env.LIFE_FILE
    ? // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Written by hand, for one run.
      (JSON.parse(readFileSync(process.env.LIFE_FILE, "utf8")) as Script)
    : given;

  const written: Step[] = [];
  const said = await failure(script, { outside, written });

  if (said) {
    const { country, since, timeZone } = script;

    const { said: last, steps } = process.env.LIFE_WHOLE
      ? { said, steps: written }
      : await shorten({ country, since, steps: written, timeZone }, { outside, said });

    throw new Error(
      [
        `${name}, since ${since} in ${timeZone}, ${country ?? "US"}, at its shortest:`,
        ...steps.map((step, index) => `  ${index + 1}. ${nameStep(step)}`),
        last,
      ].join("\n"),
    );
  }
}
