import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { describe, expect, it } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { COMPANY_CHANGES, companyChange } from "../../_test-utils/company-change-cases";
import { companyWorld, readCompanyView } from "../../_test-utils/company-world";
import { FIX_HANDLERS } from "../../content-fixes/handlers/registry";
import { checkBrandChanges, proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges, undoBrandChanges } from "./publish-brand-changes";

function idsIn(value: unknown): string[] {
  return collectJsonStrings(value).filter((text) => isUuid(text));
}

function swapId(change: object, from: string, to: string): object {
  return JSON.parse(JSON.stringify(change).replaceAll(from, to)) as object;
}

const operations = FIX_HANDLERS.filter(
  (handler) => handler.audience !== "staff" && handler.proposal,
).map((handler) => `${handler.model} ${handler.op}`);

const toInput = (...changes: object[]) => ({
  fixes: changes.map((change) => ({ changes: [change] })),
});

describe.each(operations)("a company's %s", (operation) => {
  it("changes only its own rows, and an undo puts them back", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const [before, theirs] = await Promise.all([readCompanyView(world), readCompanyView(other)]);

    const published = await publishBrandChanges({
      input: toInput(companyChange(operation, world)),
      organizationId: world.organizationId,
    });

    expect(published).toMatchObject({ fixes: [{ status: "applied" }], status: "published" });
    await expect(readCompanyView(world)).resolves.not.toStrictEqual(before);
    await expect(readCompanyView(other)).resolves.toStrictEqual(theirs);

    const batchId = "batchId" in published ? published.batchId : "";

    await expect(
      undoBrandChanges({ input: { batchId }, organizationId: world.organizationId }),
    ).resolves.toMatchObject({ fixes: [{ status: "applied" }], status: "published" });

    await expect(readCompanyView(world)).resolves.toStrictEqual(before);
  });

  it("refuses another company's row anywhere in it, like one that doesn't exist", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);
    const theirs = companyChange(operation, other);
    const mine = companyChange(operation, world);
    const swapped = idsIn(mine).map((id, index) => ({ id, theirId: idsIn(theirs)[index] ?? "" }));

    const answers = await Promise.all(
      swapped.flatMap(({ id, theirId }) =>
        [theirId, randomUUID()].map(async (wrong) => {
          const result = await checkBrandChanges({
            input: toInput(swapId(mine, id, wrong)),
            organizationId: world.organizationId,
          });

          return "message" in result ? result.message.replace(wrong, "<id>") : result.status;
        }),
      ),
    );

    expect(answers).toStrictEqual(answers.map(() => "Nothing of yours has the id <id>."));
  });
});

describe(proposeBrandChanges, () => {
  it("has a case for every operation open to companies", () => {
    expect(Object.keys(COMPANY_CHANGES).toSorted()).toStrictEqual(operations.toSorted());
  });

  it("refuses a batch whole when one change in it is another company's", async () => {
    const [world, other] = await Promise.all([companyWorld(), companyWorld()]);
    await signInAs(world.owner);

    const result = await proposeBrandChanges({
      input: toInput(companyChange("Lesson set", world), companyChange("Lesson set", other)),
      organizationId: world.organizationId,
    });

    expect(result).toMatchObject({ status: "invalid" });

    await expect(
      prisma.contentFix.count({ where: { organizationId: world.organizationId } }),
    ).resolves.toBe(0);
  });
});
