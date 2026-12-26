import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { startList } from "../_test-utils/full/fill-people";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { readPeopleList } from "./people-list";

/** Somebody already there, and the line that may be them. */
const unsure = (
  { id, name }: { id: string; name: string },
  {
    email,
    firstDay = null,
    listed,
    number = null,
    row,
  }: {
    email: string | null;
    firstDay?: string | null;
    listed: string;
    number?: string | null;
    row: number;
  },
) => ({
  first: {
    email: `${name.toLowerCase().replace(" ", ".")}@finch.example`,
    firstDay: "2026-03-02",
    name,
    number: null,
    phone: null,
    team: "Support",
  },
  id: `${id}-${row}`,
  into: null,
  isLikely: false,
  knownId: id,
  row,
  second: { email, firstDay, name: listed, number, phone: null, team: "Support" },
});

describe("a list nobody added yet", () => {
  it("says who's new, what changes and who it isn't sure of, to whoever runs the company alone", async () => {
    const world = await makeTeamsWorld();
    const { elena, leo, marcus, nina, noah, priya, writer } = world.people;
    const sent = await startList(world);

    const [maya, victor] = await Promise.all(
      (["maya", "victor"] as const).map((as) =>
        get(world, { as, capability: readPeopleList, sent }),
      ),
    );

    expect(victor).toStrictEqual(maya);

    expect(maya).toStrictEqual({
      added: [
        {
          email: "hugo@finch.example",
          firstDay: "2099-01-08",
          name: "Hugo Silva",
          row: 0,
          sheet: "Days",
          teams: ["Night shift"],
        },
        {
          email: null,
          firstDay: null,
          name: "Elena Petrov",
          row: 1,
          sheet: "Days",
          teams: ["Warehouses"],
        },
        {
          email: null,
          firstDay: null,
          name: "Nin Park",
          row: 3,
          sheet: "Days",
          teams: ["Support"],
        },
        {
          email: null,
          firstDay: null,
          name: "Ines Raman",
          row: 5,
          sheet: "Days",
          teams: ["Support"],
        },
        {
          email: "marcus@finch.example",
          firstDay: "2099-01-08",
          name: "Marcus Lee",
          row: 6,
          sheet: "Days",
          teams: ["Support"],
        },
        {
          email: null,
          firstDay: "2099-01-08",
          name: "Ida Bloom",
          row: 7,
          sheet: "Nights",
          teams: ["Nights"],
        },
        {
          email: null,
          firstDay: "2099-01-15",
          name: "Ida Bloom",
          row: 8,
          sheet: "Nights",
          teams: ["Nights"],
        },
      ],
      changed: [
        {
          email: "leo.martins@finch.example",
          firstDay: "2099-01-08",
          id: leo.id,
          name: "Leo Martins",
          number: null,
          place: "Albany",
          teams: ["Warehouse"],
        },
        {
          email: null,
          firstDay: "2099-01-08",
          id: writer.id,
          name: "Aisha Bello",
          number: "1099",
          place: null,
          teams: [],
        },
      ],
      doubts: [
        {
          first: {
            email: null,
            firstDay: "2099-01-08",
            name: "Ida Bloom",
            number: "2101",
            phone: "6075550134",
            team: "Nights",
          },
          id: "7-8",
          into: 7,
          isLikely: false,
          knownId: null,
          row: 8,
          second: {
            email: null,
            firstDay: "2099-01-15",
            name: "Ida Bloom",
            number: "2102",
            phone: "6075550177",
            team: "Nights",
          },
        },
        {
          first: {
            email: "elena.petrova@finch.example",
            firstDay: "2026-03-02",
            name: "Elena Petrova",
            number: null,
            phone: null,
            team: "Warehouse",
          },
          id: `${elena.id}-1`,
          into: null,
          isLikely: false,
          knownId: elena.id,
          row: 1,
          second: {
            email: null,
            firstDay: null,
            name: "Elena Petrov",
            number: null,
            phone: null,
            team: "Warehouses",
          },
        },
        unsure({ id: nina.id, name: "Nina Park" }, { email: null, listed: "Nin Park", row: 3 }),
        unsure(
          { id: priya.id, name: "Priya Raman" },
          { email: "priya.raman@finch.example", listed: "Ines Raman", row: 5 },
        ),
        unsure(
          { id: marcus.id, name: "Marcus Lee" },
          {
            email: "marcus@finch.example",
            firstDay: "2099-01-08",
            listed: "Marcus Lee",
            number: "1057",
            row: 6,
          },
        ),
      ],
      fileName: "people.csv",
      id: sent.listId,
      isFirst: false,
      leads: [{ lead: "Hugo Silva", lines: ["7"], name: "Hugo Silva", team: "Nights" }],
      missing: [{ id: noah.id, name: "Noah Fischer" }],
      mistyped: [],
      newTeams: [
        { id: "new:night shift", lines: ["0"], name: "Night shift" },
        { id: "new:warehouses", lines: ["1"], name: "Warehouses" },
        { id: "new:nights", lines: ["7", "8"], name: "Nights" },
      ],
      same: 0,
      teamDoubts: [
        {
          id: "team:warehouses",
          people: ["Elena Petrov"],
          sameAs: "Warehouse",
          team: "Warehouses",
        },
      ],
      unread: {
        columns: ["Birth date", "Phone"],
        days: [{ day: "31/02/2099", name: "Elena Petrov" }],
        hasColumns: false,
        words: [],
      },
    });

    const others = await Promise.all(
      (["marcus", "elena", "writer", "nina", "former", "waiting"] as const).map((as) =>
        ask(world, { as, capability: readPeopleList, sent }),
      ),
    );

    expect(others.map(({ status }) => status)).toStrictEqual([
      "forbidden",
      "forbidden",
      "forbidden",
      "forbidden",
      "notFound",
      "notFound",
    ]);
  });
});
