import { describe, expect, it } from "vitest";
import { listItems } from "./list-items";

describe(listItems, () => {
  it("draws a run of tools as a list, and the sentences around it as paragraphs", () => {
    expect(
      listItems([
        "You join the team that builds the editor.",
        "React and MobX on the frontend",
        "Node.js and Postgres on the backend",
        "Everyone ships in their first week!",
      ]),
    ).toStrictEqual([false, true, true, false]);
  });

  it("keeps a lone line with no full stop as a paragraph", () => {
    expect(listItems(["Start in March", "The team is in Porto."])).toStrictEqual([false, false]);
  });
});
