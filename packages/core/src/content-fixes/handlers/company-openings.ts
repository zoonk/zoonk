import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { pickAvailableSlug, toSlug } from "@zoonk/utils/string";
import { z } from "zod";
import {
  OPENING_SECTIONS,
  toOwnSections,
  writeOwnLines,
} from "../../brands/openings/_utils/line-rows";
import { isPastDay } from "../../brands/openings/_utils/opening-facts";
import { type FixScope } from "../_utils/fix-scope";
import { type Json } from "../_utils/resolved-change";
import { createHandler } from "./company-create";
import {
  applicantsKnow,
  applyUrl,
  factFields,
  place,
  productIds,
  rowFields,
  sectionFields,
  title,
} from "./opening-fields";
import { changesField, sharedRowHandler } from "./shared-row";

const openingFields = { ...rowFields, ...sectionFields, productIds };

const paySchema = z.object({
  payCurrency: factFields.payCurrency.default(null),
  payMax: factFields.payMax.default(null),
  payMin: factFields.payMin.default(null),
});

function payProblem(next: Record<string, Json>): string | null {
  const { payCurrency, payMax, payMin } = paySchema.parse(next);

  if ((payMin === null) !== (payMax === null)) {
    return "payMin and payMax go together: the same number twice for one amount, or null for both.";
  }

  if (payMin !== null && payMax !== null && payMin > payMax) {
    return "payMin is more than payMax.";
  }

  return payMin !== null && payCurrency === null ? "payCurrency: an amount needs one." : null;
}

async function productsProblem(
  db: TransactionClient,
  { ids, organizationId }: { ids: readonly string[]; organizationId: string },
): Promise<string | null> {
  const products = await db.query.products.findMany({
    columns: { id: true },
    where: { id: { in: [...ids] }, organizationId },
  });

  const missing = ids.find((id) => !products.some((product) => product.id === id));
  return missing ? `productIds: no Product with id ${missing}.` : null;
}

async function writeProducts(
  tx: TransactionClient,
  { ids, openingId }: { ids: readonly string[]; openingId: string },
): Promise<void> {
  await tx.delete(tables.openingProducts).where(matching.openingProducts({ openingId }));

  if (ids.length > 0) {
    await tx
      .insert(tables.openingProducts)
      .values(ids.map((productId) => ({ openingId, productId })));
  }
}

const sectionsSchema = z.object(sectionFields).partial();

/** The sections `values` names, in the language the job is written in. The others stay. */
async function writeSections(
  tx: TransactionClient,
  { openingId, values }: { openingId: string; values: Record<string, Json> },
): Promise<void> {
  const said = sectionsSchema.parse(values);
  const sections = OPENING_SECTIONS.filter((section) => said[section] !== undefined);

  if (sections.length === 0) {
    return;
  }

  const { language, organization } = foundRow(
    await tx.query.brandOpenings.findFirst({
      columns: { language: true },
      where: { id: openingId },
      with: {
        organization: { columns: {}, with: { brandSite: { columns: { languages: true } } } },
      },
    }),
  );

  const own = language ?? organization.brandSite?.languages[0] ?? "en";

  if (language === null) {
    foundRow(
      await tx
        .update(tables.brandOpenings)
        .set({ language: own })
        .where(eq(tables.brandOpenings.id, openingId))
        .returning({ id: tables.brandOpenings.id }),
    );
  }

  await writeOwnLines(tx, {
    keepsRemoved: true,
    language: own,
    lines: sections.flatMap((section) => (said[section] ?? []).map((text) => ({ section, text }))),
    openingId,
    sections,
  });
}

export const openingSet = sharedRowHandler({
  audience: "company",
  fields: openingFields,
  load: async (db, id) => {
    const row = await db.query.brandOpenings.findFirst({
      where: { id },
      with: {
        lines: { orderBy: { position: "asc" }, with: { words: true } },
        products: { orderBy: { productId: "asc" } },
      },
    });

    return (
      row && {
        row: {
          applicantsKnow: row.applicantsKnow,
          applyUrl: row.applyUrl,
          closesOn: row.closesOn,
          employment: row.employment,
          pay: row.pay,
          payCurrency: row.payCurrency,
          payMax: row.payMax,
          payMin: row.payMin,
          payPeriod: row.payPeriod,
          place: row.place,
          postedOn: row.postedOn,
          status: row.status,
          team: row.team,
          title: row.title,
          workMode: row.workMode,
          ...toOwnSections({ language: row.language, lines: row.lines }),
          productIds: row.products.map(({ productId }) => productId),
        },
        unit: { id, kind: "brandOpening" },
      }
    );
  },
  model: "BrandOpening",
  named: (values) => values.productIds,
  rules:
    "A job opening: its facts, and what its posting says, a list of lines for each section in the language it's written in. Send a whole section. A line you change is translated again into the page's other languages. Its address keeps its slug.",
  table: "brand_openings",
  validate: async (row, next, { db, id }) => {
    const changes = (field: string) => changesField({ next, row }, field);

    if (
      (changes("status") || changes("closesOn")) &&
      next.status === "open" &&
      isPastDay({ day: factFields.closesOn.parse(next.closesOn ?? null), now: new Date() })
    ) {
      return "closesOn: this day is over, so the job can't be open.";
    }

    if (["payCurrency", "payMax", "payMin"].some((field) => changes(field))) {
      const problem = payProblem(next);

      if (problem) {
        return problem;
      }
    }

    if (!changes("productIds")) {
      return null;
    }

    const { organizationId } = foundRow(
      await db.query.brandOpenings.findFirst({ columns: { organizationId: true }, where: { id } }),
    );

    return productsProblem(db, { ids: productIds.parse(next.productIds), organizationId });
  },
  write: async (tx, id, values, { now }) => {
    foundRow(
      await tx
        .update(tables.brandOpenings)
        .set({ ...z.object(rowFields).partial().parse(values), editedAt: now })
        .where(eq(tables.brandOpenings.id, id))
        .returning({ id: tables.brandOpenings.id }),
    );

    if (values.productIds !== undefined) {
      await writeProducts(tx, { ids: productIds.parse(values.productIds), openingId: id });
    }

    await writeSections(tx, { openingId: id, values });
  },
});

/** Undoing an opening closes it, as filling it does, since people may already have a plan for it. */
async function closeOpening(db: TransactionClient, id: string, scope: FixScope) {
  return openingSet.propose(db, { id, model: "BrandOpening", set: { status: "closed" } }, scope);
}

const newOpeningFields = z.strictObject({
  ...z.object({ ...factFields, ...sectionFields, productIds }).partial().shape,
  applicantsKnow: applicantsKnow.optional(),
  applyUrl,
  place: place.optional(),
  team: place.optional(),
  title,
});

export const openingCreate = createHandler({
  fields: newOpeningFields,
  model: "BrandOpening",
  named: (fields) => fields.productIds,
  prepare: async (db, { fields, organizationId }) => {
    const problem =
      payProblem(z.record(z.string(), z.json()).parse(fields)) ??
      (isPastDay({ day: fields.closesOn ?? null, now: new Date() })
        ? "closesOn: this day is over."
        : null) ??
      (fields.productIds
        ? await productsProblem(db, { ids: fields.productIds, organizationId })
        : null);

    return problem ? { problem } : { row: fields };
  },
  row: newOpeningFields,
  rules:
    "create: { title, applyUrl, place?, team?, applicantsKnow? } adds a job opening. It takes the facts and sections `set` does too, in the page's main language.",
  table: "brand_openings",
  toFields: (row) => row,
  undo: closeOpening,
  unit: (id) => ({ id, kind: "brandOpening" }),
  write: async (tx, { id, organizationId, row }, { now }) => {
    const taken = await tx.query.brandOpenings.findMany({
      columns: { slug: true },
      where: { organizationId },
    });

    const { about, asks, company, does, offers, plus, productIds: worksOn, steps, ...values } = row;

    await tx
      .insert(tables.brandOpenings)
      .values({
        ...values,
        id,
        organizationId,
        postedOn: values.postedOn ?? now.toISOString().slice(0, 10),
        slug: pickAvailableSlug({
          base: toSlug(row.title) || "job",
          taken: taken.map((opening) => opening.slug),
        }),
      });

    if (worksOn && worksOn.length > 0) {
      await writeProducts(tx, { ids: worksOn, openingId: id });
    }

    await writeSections(tx, {
      openingId: id,
      values: z
        .record(z.string(), z.json())
        .parse(
          Object.fromEntries(
            Object.entries({ about, asks, company, does, offers, plus, steps }).filter(
              ([, lines]) => lines !== undefined,
            ),
          ),
        ),
    });
  },
});
