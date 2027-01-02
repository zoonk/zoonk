import { randomUUID } from "node:crypto";
import { STAFF_PROPOSE_SCOPE, STAFF_READ_SCOPE } from "@zoonk/auth/cli-login-contract";
import { readProposal } from "@zoonk/core/contracts/contract-proposal";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { getString } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { signInStaff, staffRequest } from "../_test-utils/requests";
import { POST as listRecords } from "../records/list/route";
import { GET as findSchools } from "../schools/route";
import { POST as proposePlan } from "./route";

const SCOPES = [STAFF_READ_SCOPE, STAFF_PROPOSE_SCOPE];

const terms = {
  endsOn: "2098-01-31",
  people: 1200,
  plan: "schoolAndLessons",
  price: {
    amount: 10_800_000,
    currency: "BRL",
    payEveryMonths: 1,
    payHow: "bankTransfer",
    unit: "everyone",
  },
  startsOn: "2097-02-01",
};

async function schoolFixture() {
  const { id } = await organizationFixture({ kind: "school" });

  return db
    .insert(tables.schools)
    .values({ id, name: `School ${id}`, place: "BR", timeZone: "America/Sao_Paulo" })
    .returning()
    .then(foundRow);
}

function propose(body: object) {
  return proposePlan(staffRequest({ body, path: "/staff/school-plans" }));
}

describe("a school's plan from the command line", () => {
  it("fills in Admin's form for a person to sign, and gives nothing itself", async () => {
    await signInStaff({ scopes: SCOPES });
    const school = await schoolFixture();

    const found = await findSchools(
      new Request(`http://localhost/staff/schools?search=${encodeURIComponent(school.name)}`),
    );

    await expect(found.json()).resolves.toMatchObject({ schools: [{ id: school.id }] });

    const answer = await propose({ schoolId: school.id, terms });
    const url = new URL(getString(await answer.json(), "approveUrl") ?? "");

    expect(url.pathname).toBe(`/schools/${school.id}`);

    expect(readProposal(url.searchParams.get("give") ?? "")).toStrictEqual({
      coveredIds: [],
      orderNumber: null,
      terms: { ...terms, ai: null },
    });

    await expect(
      db.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, school.id)),
    ).resolves.toBe(0);
  });

  it("says what's wrong with the terms, or that no school has that id", async () => {
    await signInStaff({ scopes: SCOPES });
    const school = await schoolFixture();

    const wrong = await Promise.all([
      propose({ schoolId: school.id, terms: { ...terms, plan: "plus" } }),
      propose({ schoolId: school.id, terms: { ...terms, endsOn: "2090-01-01" } }),
      propose({ schoolId: randomUUID(), terms }),
    ]);

    expect(wrong.map(({ status }) => status)).toStrictEqual([400, 400, 404]);
  });

  it("can't read a student, a family or a school's own list from there", async () => {
    await signInStaff();

    const answers = await Promise.all(
      ["SchoolPerson", "Guardian", "PersonNote", "SchoolLogin", "School"].map((model) =>
        listRecords(staffRequest({ body: { model }, path: "/staff/records/list" })),
      ),
    );

    expect(answers.map(({ status }) => status)).toStrictEqual([400, 400, 400, 400, 400]);
  });
});
