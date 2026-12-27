import { describe, expect, it } from "vitest";
import { drawLand } from "./draw-land";

const BRAZIL = "-74,-34,-34,6,0,0,200,200";

function land(codes: string, view = BRAZIL): string {
  return `<path data-land="${view}|${codes}" id="place"></path>`;
}

function countShapes(picture: string | undefined): number {
  return picture?.match(/M/gu)?.length ?? 0;
}

describe(drawLand, () => {
  it("draws neighbors asked for together as one place, without the border between them", async () => {
    const { pictures, problems } = await drawLand([land("BR-GO"), land("BR-GO,BR-DF")]);

    expect(problems).toStrictEqual([]);
    // The Federal District is a hole in Goiás until both are one.
    expect(pictures.map((picture) => countShapes(picture))).toStrictEqual([2, 1]);
  });

  it("keeps a country that crosses the 180° meridian on its own side of the map", async () => {
    const { pictures } = await drawLand([land("RU", "-20,35,180,80,0,0,300,100")]);

    const across = [...(pictures[0] ?? "").matchAll(/[ML](?<x>[\d.]+) /gu)].map(({ groups }) =>
      Number(groups?.x),
    );

    // Kaliningrad, its westernmost place, is at 20° east.
    expect(Math.min(...across)).toBeGreaterThan(50);
  });

  it("gives no picture when its land is more than a phone could take", async () => {
    const many = land("NO,CA,RU,ID", "-170,-56,190,80,0,0,900,600").repeat(60);

    await expect(drawLand([many])).resolves.toMatchObject({
      pictures: [],
      problems: [expect.stringContaining("too much land")],
    });
  });

  it("stops a drawing that asks for more outlines than it could ever show", async () => {
    const maps = Array.from({ length: 200 }, (_, index) =>
      land("NO,CA,RU,ID,US,GL", `-10,${index / 10},10,30,0,0,20,20`),
    );

    const startedAt = Date.now();

    await expect(drawLand(maps)).resolves.toMatchObject({ pictures: [] });
    expect(Date.now() - startedAt).toBeLessThan(5000);
  });

  it("says which code is nobody's, so the drawing goes back to be fixed", async () => {
    await expect(drawLand([land("BR-XX")])).resolves.toMatchObject({
      problems: ["there's no country or state with the code “BR-XX”"],
    });
  });
});
