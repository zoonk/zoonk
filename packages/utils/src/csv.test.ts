import { describe, expect, it } from "vitest";
import { toCsvLine } from "./csv";

describe("a row of a file for a spreadsheet", () => {
  it("keeps the commas somebody wrote, and never lets their words run or open another cell", () => {
    expect(
      toCsvLine(["Badge, uniform, logins", 'The "old" form\n;=1+1', "=SUM(A1)", "Zoë; Łukasz"]),
    ).toBe(`"Badge, uniform, logins","The old form,=1+1","'=SUM(A1)","Zoë, Łukasz"\r\n`);
  });
});
