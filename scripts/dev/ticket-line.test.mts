import { describe, expect, it } from "vitest";
import { type Job, type Reading, fitsOneMore } from "./room.mts";
import { type Ticket, getNeighbors } from "./ticket-line.mts";

const NOW = 1_800_000_000_000;
const MINUTE = 60_000;

const SAYS = { nothing: undefined, runs: NOW, waits: false } as const;

const getTickets = (says: (keyof typeof SAYS)[]): Ticket[] =>
  says.map((word, index) => ({
    createdAt: NOW - MINUTE,
    name: `${word}-${index}`,
    pid: index,
    startedAt: SAYS[word],
  }));

const namesOf = (ahead: (keyof typeof SAYS)[], behind: (keyof typeof SAYS)[] = []) =>
  getNeighbors({ always: 2, place: { ahead: getTickets(ahead), behind: getTickets(behind) } }).map(
    ({ name }) => name,
  );

describe(getNeighbors, () => {
  it("counts everyone who runs and everyone ahead, but nobody behind who still waits", () => {
    expect(namesOf(["runs", "waits"], ["waits", "runs"])).toStrictEqual([
      "runs-0",
      "waits-1",
      "runs-1",
    ]);
  });

  it("reads an older checkout's jobs by the rule they follow: the first two in line run", () => {
    expect(namesOf(["nothing", "runs", "nothing"], ["nothing"])).toStrictEqual([
      "nothing-0",
      "runs-1",
    ]);

    expect(namesOf(["runs"], ["nothing"])).toStrictEqual(["runs-0"]);
    expect(namesOf([], ["nothing", "nothing"])).toStrictEqual(["nothing-0"]);
  });
});

const BUILD = 6;
const FOCUSED_TEST = 2;

const getBuilds = (age: number): Job[] => [
  { gigabytes: BUILD, startedAt: NOW - age },
  { gigabytes: BUILD, startedAt: NOW - age },
];

describe(fitsOneMore, () => {
  const PAGE_BYTES = 16_384;
  const TOTAL_GB = 64;

  const fits = ({
    compressions = 0,
    gigabytes = BUILD,
    growthGb = 0,
    running = [],
    usedGb,
  }: {
    compressions?: number;
    gigabytes?: number;
    growthGb?: number;
    running?: Job[];
    usedGb?: number;
  }) => {
    const now: Reading = { at: NOW, compressions, pageBytes: PAGE_BYTES, usedGb };
    const before: Reading = { ...now, at: NOW - 2000, compressions: 0 };

    return fitsOneMore({
      before,
      gigabytes,
      growthGb: () => growthGb,
      now,
      running,
      totalGb: TOTAL_GB,
    });
  };

  it("holds memory back for jobs still growing, more for a build than for a focused test", () => {
    expect(fits({ running: getBuilds(5 * MINUTE), usedGb: 50 })).toBe(true);
    expect(fits({ running: getBuilds(0), usedGb: 42 })).toBe(false);
    expect(fits({ running: getBuilds(MINUTE / 2), usedGb: 42 })).toBe(true);
    expect(fits({ gigabytes: FOCUSED_TEST, running: getBuilds(0), usedGb: 42 })).toBe(true);
  });

  it("holds memory back for servers that haven't grown yet", () => {
    expect(fits({ growthGb: 10, usedGb: 42 })).toBe(true);
    expect(fits({ growthGb: 11, usedGb: 42 })).toBe(false);
  });

  it("adds nothing while the machine compresses hard, or when it can't tell", () => {
    expect(fits({ compressions: 100_000, usedGb: 30 })).toBe(false);
    expect(fits({})).toBe(false);
  });
});
