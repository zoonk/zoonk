import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signUploadPlaces } from "../../_test-utils/blob-uploads";
import { fillPhotos, pickFaces } from "../_test-utils/full/fill-looks";
import { fillPictures } from "../_test-utils/full/fill-pictures";
import { type FullRead } from "../_test-utils/full/full-read";
import { FULL_READS } from "../_test-utils/full/full-reads";
import { makeFullWorld } from "../_test-utils/full/full-world";
import { NEVER_FILLED } from "../_test-utils/full/never-filled";
import { READS } from "../_test-utils/operations";
import { listFields, listFilled } from "../_test-utils/output-fields";
import { type Secret, hideSecrets, listLeaks } from "../_test-utils/secrets";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";

/** Mornings, working days and laws with a date answer by the day it is. */
const A_WEDNESDAY = new Date("2026-12-16T15:00:00Z");

type Asked = Omit<FullRead, "isPaid"> & { isPaid?: boolean };

describe("what a read says", () => {
  let full: TeamsWorld;
  const secrets: Secret[] = [];

  beforeAll(async () => {
    vi.useFakeTimers({ now: A_WEDNESDAY, toFake: ["Date"] });
    full = await makeFullWorld();

    const hidden = await Promise.all([
      hideSecrets(full, { lead: "leo", of: "nina" }),
      hideSecrets(full, { lead: "elena", of: "carla" }),
    ]);

    secrets.push(...hidden.flat());
  }, 60_000);

  beforeEach(() => {
    vi.useFakeTimers({ now: A_WEDNESDAY, toFake: ["Date"] });
    signUploadPlaces();
  });

  describe.each(READS)("$name", ({ ask, by, chosen, input, name, output, who }) => {
    it("is all it can say to somebody who may hear it, and nothing that's hidden", async () => {
      const filled = new Set<string>();

      const readAs = async (world: TeamsWorld, persona: Persona, sent: unknown) => {
        const answer = await ask(world, persona, sent);

        expect(listLeaks({ answer, persona, secrets })).toStrictEqual([]);

        if (answer.status === "ready") {
          listFilled(answer.data).forEach((path) => filled.add(path));
        }

        return answer;
      };

      const readMore = async ({ as = by, input: send, isOwnWorld, isPaid = true }: Asked) => {
        const world = isOwnWorld ? await makeTeamsWorld({ hasOwnThings: true, isPaid }) : full;
        const asked = await send(world, as);

        if (isOwnWorld) {
          await fillPictures(world);
          await fillPhotos(world);
          await pickFaces(world, ["leo", "nina"]);
        }

        const answer = await readAs(world, as, asked);

        expect(answer).toMatchObject({ status: "ready" });
      };

      await readMore({ ...chosen, isOwnWorld: true });

      for (const persona of who(full)) {
        // oxlint-disable-next-line no-await-in-loop -- One company, asked by one person after another.
        await readAs(full, persona, await input(full, persona));
      }

      for (const more of FULL_READS[name] ?? []) {
        // oxlint-disable-next-line no-await-in-loop -- Some of them write in that company first.
        await readMore(more);
      }

      expect(listFields(output).filter((path) => !filled.has(path))).toStrictEqual(
        Object.keys(NEVER_FILLED[name] ?? {}),
      );
    });
  });
});
