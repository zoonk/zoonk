import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { collectJsonStrings, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { describe, expect, it } from "vitest";
import { brandMemberFixture, signInAs } from "../../_test-utils/brand-member";
import { COMPANY_CHANGES, companyChange } from "../../_test-utils/company-change-cases";
import { companyWorld, readCompanyView } from "../../_test-utils/company-world";
import { COMPANY_MODELS, FIX_HANDLERS } from "../../content-fixes/handlers/registry";
import { getBrandChangeReview } from "./get-brand-change-review";
import { checkBrandChanges, proposeBrandChanges } from "./propose-brand-changes";
import { publishBrandChanges, undoBrandChanges } from "./publish-brand-changes";

function idsIn(value: unknown): string[] {
  return collectJsonStrings(value).filter((text) => isUuid(text));
}

function swapId(change: object, from: string, to: string): object {
  return JSON.parse(JSON.stringify(change).replaceAll(from, to)) as object;
}

/** The level a chapter sits at, which a company's course never shows. */
const NOT_READ = ["beginner"];

/** An operation says so in its fields or rules when it takes an address. */
const ADDRESS = /\b(?:applyUrl|url|website)\b/u;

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

const UNSAFE_ADDRESSES = ["javascript", "JaVaScRiPt", "java\tscript", "data", "vbscript"].map(
  (scheme) => `${scheme}:alert(1)`,
);

/** Every copy of `value` with one of its texts replaced by what `rewrite` makes of it. */
function withEachText(value: unknown, rewrite: (text: string) => string | null): unknown[] {
  if (typeof value === "string") {
    const rewritten = rewrite(value);
    return rewritten === null ? [] : [rewritten];
  }

  if (Array.isArray(value)) {
    const entries: unknown[] = value;

    return entries.flatMap((entry, index) =>
      withEachText(entry, rewrite).map((changed) => entries.with(index, changed)),
    );
  }

  return isJsonObject(value)
    ? Object.entries(value).flatMap(([key, entry]) =>
        withEachText(entry, rewrite).map((changed) => ({ ...value, [key]: changed })),
      )
    : [];
}

describe("addresses people click", () => {
  it.each(operations)("never takes one that runs code in a company's %s", async (operation) => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { model, ...change } = companyChange(operation, world) as { model: string };

    const unsafe = [
      ...UNSAFE_ADDRESSES.flatMap((address) =>
        withEachText(change, (text) => (text.startsWith("http") ? address : null)),
      ),
      ...withEachText(change, (text) =>
        text.startsWith("http") || idsIn(text).length > 0
          ? null
          : `${text} [Read](javascript:alert(1))`,
      ),
    ];

    const answers = await Promise.all(
      unsafe.map(async (changed) => {
        const input = toInput({ ...(changed as object), model });
        const result = await checkBrandChanges({ input, organizationId: world.organizationId });
        return result.status;
      }),
    );

    expect(answers).toStrictEqual(answers.map(() => "invalid"));
  });

  it("has an address to break in every operation that takes one", async () => {
    const world = await companyWorld();

    const taking = operations.filter(
      (operation) =>
        withEachText(companyChange(operation, world), (text) =>
          text.startsWith("http") ? "" : null,
        ).length > 0,
    );

    const fields = [...COMPANY_MODELS].flatMap(([model, listed]) =>
      listed
        .filter(({ fields: names, rules }) => ADDRESS.test([...names, rules].join(" ")))
        .map(({ operation }) => `${model} ${operation}`),
    );

    expect(taking.toSorted()).toStrictEqual(fields.toSorted());
  });

  it("keeps the company's own website on the domain it proved", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);

    await expect(
      publishBrandChanges({
        input: toInput({
          id: world.organizationId,
          model: "Organization",
          set: { website: "https://someone-else.example/" },
        }),
        organizationId: world.organizationId,
      }),
    ).resolves.toMatchObject({ status: "invalid" });
  });
});

describe("what the approver reads", () => {
  it.each(operations)("names everything a company's %s adds or changes", async (operation) => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const change = companyChange(operation, world);

    const proposed = await proposeBrandChanges({
      input: toInput(change),
      organizationId: world.organizationId,
    });

    const review = await getBrandChangeReview({
      batchId: "batchId" in proposed ? proposed.batchId : "",
    });

    if (review.status !== "ready") {
      throw new Error(`Expected a review, got ${review.status}`);
    }

    const [shown] = review.changes;

    // Something archived or removed is named by its title or shown by its words.
    expect(shown?.title ?? shown?.items.find((item) => item.kind !== "presence")).toBeTruthy();

    const read = collectJsonStrings(shown).join("\n");
    const known = new Set([...collectJsonStrings(world), ...NOT_READ]);

    const unread = collectJsonStrings({ ...change, model: "" }).filter(
      (text) => !isUuid(text) && !known.has(text) && !read.includes(text),
    );

    expect(unread).toStrictEqual([]);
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

  it("keeps a product on the company's own domain, so research never takes it for another's", async () => {
    const world = await companyWorld();
    await signInAs(world.owner);
    const { organizationId, product } = world;

    const published = await publishBrandChanges({
      input: toInput({
        id: product.id,
        model: "Product",
        set: { name: "Someone Else's Product", website: "https://someone-else.example/" },
      }),
      organizationId,
    });

    expect(published).toMatchObject({ status: "invalid" });
  });

  it("asks an admin for the company's name, color and languages", async () => {
    const world = await companyWorld();
    const { organizationId } = world;
    const { user } = await brandMemberFixture({ organizationId, role: "member" });
    await signInAs(user);

    const answers = await Promise.all(
      ["BrandSite set", "Organization set"].map((operation) =>
        publishBrandChanges({ input: toInput(companyChange(operation, world)), organizationId }),
      ),
    );

    expect(answers).toStrictEqual([{ status: "forbidden" }, { status: "forbidden" }]);
  });

  it("lets an admin choose whether the company pays for people who prepare for its jobs", async () => {
    const { organizationId } = await companyWorld();
    const { user } = await brandMemberFixture({ organizationId, role: "admin" });
    await signInAs(user);

    const { id } = await prisma.brandSite.findUniqueOrThrow({ where: { organizationId } });

    const input = toInput({ id, model: "BrandSite", set: { color: "#1a5fb4", paysJobPrep: true } });

    const proposed = await proposeBrandChanges({ input, organizationId });

    const review = await getBrandChangeReview({
      batchId: "batchId" in proposed ? proposed.batchId : "",
    });

    // Whoever approves it reads who pays, also beside a change of color.
    expect(review).toMatchObject({
      changes: [
        {
          items: expect.arrayContaining([
            { after: "true", before: "false", kind: "field", part: "paysJobPrep" },
          ]),
        },
      ],
    });

    const published = await publishBrandChanges({
      input: { ...input, requestKey: randomUUID() },
      organizationId,
    });

    expect(published).toMatchObject({ status: "published" });

    await expect(prisma.brandSite.findUnique({ where: { organizationId } })).resolves.toMatchObject(
      { paysJobPrep: true },
    );
  });
});
