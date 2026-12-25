import { tableFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { checkActivityAnswer } from "./activity-answers";
import { getActivityExpected } from "./activity-expected";
import { activityContentSchema } from "./activity-templates";
import { tableAmountText, visibleTable } from "./templates/fill-table";
import { tableKey } from "./templates/table-layout";
import { validateActivity } from "./validate-activity";

const { purchases, budget, receipt } = tableFixtures;
const sheet = activityContentSchema.parse(purchases);
const plan = activityContentSchema.parse(budget);

function answer(pairs: Record<string, string>) {
  return { kind: "assignment" as const, pairs };
}

describe("fillTable", () => {
  it("refuses a calculated amount that would require a minus key", () => {
    const fields = tableKey.parse(budget.fields);
    const salary = fields.source.facts[0]?.value;

    if (salary?.kind !== "amount") {
      throw new Error("Missing salary");
    }

    salary.minor = 200_000;

    expect(validateActivity({ ...budget, fields })).toMatchObject({ ok: false });
  });

  it.each(Object.entries(tableFixtures))("hides the key of %s", (_, fixture) => {
    const view = visibleTable(tableKey.parse(fixture.fields), "pt");

    expect(view?.grid).toBeDefined();
    expect(JSON.stringify(view)).not.toMatch(/chip|sum|subtract|rowOrder|90000|balance/u);
  });

  it("writes Spanish amounts Mexico's way, as the lesson's text does", () => {
    const view = visibleTable(tableKey.parse(budget.fields), "es");

    expect(view?.facts.map((fact) => fact.text)).toContain("R$ 1,200");
    expect(tableAmountText("120050", "es")).toBe("1200.5");
  });

  it("keeps a swapped record and marks only its wrong price", () => {
    const pairs = { r1c0: "p5", r1c1: "p4", r2c0: "p1", r2c1: "p0" };

    expect(checkActivityAnswer(sheet, answer(pairs))).toBe(true);

    expect(getActivityExpected(sheet, answer({ ...pairs, r1c1: "p2" }))).toStrictEqual({
      answer: answer(pairs),
      kind: "interaction",
    });
  });

  it("reserves matched instances before assigning an equivalent to a miss", () => {
    const fields = tableKey.parse(purchases.fields);
    fields.source.facts[0]!.value = fields.source.facts[4]!.value;
    const pairs = { r1c0: "p1", r1c1: "p4", r2c0: "p5", r2c1: "p0" };

    expect(
      getActivityExpected(
        {
          ...purchases,
          check: { explanation: "Check", kind: "interaction" },
          fields,
          template: "fillTable",
        },
        answer({ ...pairs, r1c1: "p2" }),
      ),
    ).toMatchObject({ answer: answer(pairs) });
  });

  it("accepts one canonical amount, counts zero as an attempt and refuses forged shapes", () => {
    const pairs = { r1c0: "p2", r1c1: "p1", r3c0: "p0", r3c1: "90000" };

    expect(checkActivityAnswer(plan, answer(pairs))).toBe(true);

    expect(getActivityExpected(plan, answer({ ...pairs, r3c1: "0" }))).toMatchObject({
      answer: answer(pairs),
    });

    for (const bad of [
      {},
      { ...pairs, r1c0: "p1" },
      { ...pairs, r3c1: "090000" },
      { ...pairs, r3c1: "p0" },
      { ...pairs, r1c1: "p9" },
      { ...pairs, other: "p3" },
    ]) {
      expect(getActivityExpected(plan, answer(bad))).toBeNull();
    }
  });

  it("refuses order shortcuts and repeated operands", () => {
    const fields = tableKey.parse(budget.fields);
    const [pay, food, bus, rent] = fields.source.facts;

    expect(
      validateActivity({
        ...budget,
        fields: { ...fields, source: { facts: [pay, rent, bus, food], title: "" } },
      }).ok,
    ).toBe(false);

    const last = fields.rows.at(-1)?.cells["1"];

    if (last && "sum" in last) {
      last.sum.subtract.push("pay");
    }

    expect(validateActivity({ ...budget, fields }).ok).toBe(false);
  });

  it("resolves a tie by placed headers and permits a whole column swap", () => {
    const fields = tableKey.parse(purchases.fields);
    fields.rows = fields.rows.slice(0, 1);
    fields.chips.push({ id: "name", label: "Item" }, { id: "price", label: "Valor" });

    fields.columns = [
      { header: { cell: "name", chip: "name" }, id: "0" },
      { header: { cell: "price", chip: "price" }, id: "1" },
    ];

    const content = activityContentSchema.parse({ ...purchases, fields });
    const swapped = { r0c0: "p7", r0c1: "p6", r1c0: "p0", r1c1: "p1" };

    expect(checkActivityAnswer(content, answer(swapped))).toBe(true);

    expect(
      getActivityExpected(content, answer({ ...swapped, r1c0: "p1", r1c1: "p0" })),
    ).toMatchObject({ answer: answer(swapped) });
  });

  it("rejects a printed balance even on a nonselectable fact", () => {
    const fields = tableKey.parse(budget.fields);

    fields.source.facts.push({
      id: "printed",
      label: "Yesterday",
      value: { kind: "amount", minor: 90_000, unit: "R$" },
    });

    expect(validateActivity({ ...budget, fields }).ok).toBe(false);
  });

  it("requires two spare pieces only when each placement has a different kind", () => {
    const fields = tableKey.parse(purchases.fields);

    fields.rows = [
      {
        cells: {
          "0": { cell: "item", chip: "b" },
          "1": { given: { kind: "amount", minor: 4700, unit: "R$" } },
        },
        id: "one",
      },
    ];

    fields.chips = [
      { fact: "d", id: "d" },
      { fact: "b", id: "b" },
    ];

    expect(validateActivity({ ...purchases, fields }).ok).toBe(false);

    fields.chips.push({ fact: "f", id: "f" });
    fields.source.facts.reverse();

    expect(validateActivity({ ...purchases, fields }).ok).toBe(true);
  });

  it("rejects a record with only one date to choose from", () => {
    expect(
      validateActivity({
        ...receipt,
        fields: { ...receipt.fields, chips: receipt.fields.chips.slice(1) },
      }).ok,
    ).toBe(false);
  });
});
