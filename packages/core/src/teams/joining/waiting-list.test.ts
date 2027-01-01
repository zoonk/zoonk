import { describe, expect, it } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { startList } from "../_test-utils/full/fill-people";
import { makeTeamsWorld } from "../_test-utils/teams-world";
import { readPeopleList } from "./people-list";

describe("a list nobody added yet", () => {
  it("says who's new, what changes and who needs an email, to whoever runs the company alone", async () => {
    const world = await makeTeamsWorld();
    const { leo, noah, writer } = world.people;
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
        // Another email than the one Marcus logs in with is another person, whatever his name.
        {
          email: "marcus@finch.example",
          firstDay: "2099-01-08",
          name: "Marcus Lee",
          row: 6,
          sheet: "Days",
          teams: ["Support"],
        },
        {
          email: "ida@finch.example",
          firstDay: "2099-01-08",
          name: "Ida Bloom",
          row: 7,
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
      fileName: "people.csv",
      id: sent.listId,
      isFirst: false,
      leads: [{ lead: "Hugo Silva", lines: ["7"], name: "Hugo Silva", team: "Nights" }],
      missing: [{ id: noah.id, name: "Noah Fischer" }],
      // A file goes by its emails, and asks nothing of a name alone.
      namesakes: [],
      needEmail: [
        { isOf: null, name: "Elena Petrov", row: 1, sheet: "Days", written: null },
        { isOf: null, name: "Nin Park", row: 3, sheet: "Days", written: null },
        {
          isOf: "Priya Raman",
          name: "Ines Raman",
          row: 5,
          sheet: "Days",
          written: "priya.raman@finch.example",
        },
        { isOf: null, name: "Ida Bloom", row: 8, sheet: "Nights", written: "ida.bloom@finch" },
      ],
      newTeams: [
        { id: "new:night shift", lines: ["0"], name: "Night shift" },
        { id: "new:nights", lines: ["7"], name: "Nights" },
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
      there: [
        { id: leo.id, name: "Leo Martins" },
        { id: writer.id, name: "Aisha Bello" },
      ],
      unread: {
        columns: ["Birth date"],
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
