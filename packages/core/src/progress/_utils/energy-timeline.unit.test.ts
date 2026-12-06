import { describe, expect, it } from "vitest";
import { projectEnergyTimeline } from "./energy-timeline";

const date = (value: string) => new Date(`${value}T00:00:00Z`);

describe(projectEnergyTimeline, () => {
  it("projects inactive days while keeping later completion rows authoritative", () => {
    const result = projectEnergyTimeline({
      cursors: [
        { date: date("2026-01-01"), energyAtEnd: 50 },
        { date: date("2026-01-04"), energyAtEnd: 80 },
      ],
      targetDate: date("2026-01-07"),
      visibleStartDate: date("2026-01-01"),
    });

    expect(result).toStrictEqual({
      averageEnergy: 64,
      visibleDays: [
        { date: date("2026-01-01"), energyAtEnd: 50 },
        { date: date("2026-01-02"), energyAtEnd: 49 },
        { date: date("2026-01-03"), energyAtEnd: 48 },
        { date: date("2026-01-04"), energyAtEnd: 80 },
        { date: date("2026-01-05"), energyAtEnd: 79 },
        { date: date("2026-01-06"), energyAtEnd: 78 },
      ],
    });
  });

  it("limits expanded days to the visible range without changing the lifetime average", () => {
    const result = projectEnergyTimeline({
      cursors: [
        { date: date("2026-01-01"), energyAtEnd: 50 },
        { date: date("2026-01-04"), energyAtEnd: 80 },
      ],
      targetDate: date("2026-01-07"),
      visibleStartDate: date("2026-01-03"),
    });

    expect(result).toStrictEqual({
      averageEnergy: 64,
      visibleDays: [
        { date: date("2026-01-03"), energyAtEnd: 48 },
        { date: date("2026-01-04"), energyAtEnd: 80 },
        { date: date("2026-01-05"), energyAtEnd: 79 },
        { date: date("2026-01-06"), energyAtEnd: 78 },
      ],
    });
  });
});
