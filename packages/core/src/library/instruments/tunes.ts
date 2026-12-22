import { type Tune } from "./contract";
import { line } from "./tune-steps";

const tunes = [
  {
    beatsPerBar: 4,
    first: line("3 2 1 2 | 3 3 3:2 | 2 2 2:2 | 3 3 3:2"),
    id: "mary-had-a-little-lamb",
    // As printed in Carmina Collegensia: today's version often goes up to 5 in its fourth bar.
    origin: { by: null, year: 1876 },
    second: line("3 2 1 2 | 3 3 3 3 | 2 2 3 2 | 1:4"),
  },
  {
    beatsPerBar: 4,
    first: line("1 1 1 2 | 3:2 2:2"),
    id: "au-clair-de-la-lune",
    origin: { by: null, year: 1821 },
    second: line("1 3 2 2 | 1:4"),
  },
  {
    beatsPerBar: 4,
    chords: line("1:4 | 5:4 | 1:4 | 5:4 | 1:4 | 5:4 | 1:4 | 5:2 1:2"),
    first: line("3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 3:1.5 2:.5 2:2"),
    id: "ode-to-joy",
    origin: { by: "Ludwig van Beethoven", year: 1826 },
    second: line("3 3 4 5 | 5 4 3 2 | 1 1 2 3 | 2:1.5 1:.5 1:2"),
  },
  {
    beatsPerBar: 4,
    first: line(
      "3 3 3:2 | 3 3 3:2 | 3 5 1:1.5 2:.5 | 3:4 | 4 4 4:1.5 4:.5 | 4 3 3 3:.5 3:.5 | 3 2 2 3 | 2:2 5:2",
    ),
    id: "jingle-bells",
    origin: { by: "James Lord Pierpont", year: 1923 },
    second: line(
      "3 3 3:2 | 3 3 3:2 | 3 5 1:1.5 2:.5 | 3:4 | 4 4 4:1.5 4:.5 | 4 3 3 3:.5 3:.5 | 5 5 4 2 | 1:4",
    ),
  },
  {
    beatsPerBar: 4,
    first: line("1 1 5 5 | 6 6 5:2 | 4 4 3 3 | 2 2 1:2 | 5 5 4 4 | 3 3 2:2"),
    id: "twinkle",
    origin: { by: null, year: 1761 },
    second: line("5 5 4 4 | 3 3 2:2 | 1 1 5 5 | 6 6 5:2 | 4 4 3 3 | 2 2 1:2"),
  },
  {
    beatsPerBar: 4,
    chords: line(
      "1:4 | 1:4 | 1:4 | 1:4 | 1:4 | 1:4 | 5:4 | 5:4 | 1:4 | 1:4 | 4:4 | 4:4 | 1:4 | 5:4 | 1:4",
    ),
    first: line("1 3 4 | 5:4 | z 1 3 4 | 5:4 | z 1 3 4 | 5:2 3:2 | 1:2 3:2 | 2:4"),
    id: "when-the-saints",
    origin: { by: null, year: 1927 },
    pickup: 3,
    second: line("z:2 3 2 | 1:3 1 | 3:2 5 5 | 5 4:3 | z:2 3 4 | 5:2 3:2 | 1:2 2:2 | 1:4"),
  },
  {
    beatsPerBar: 3,
    chords: line(
      "1:3 | 1:3 | 4:3 | 1:3 | 1:3 | 1:3 | 5:3 | 5:3 | 1:3 | 1:3 | 4:3 | 1:3 | 1:3 | 5:3 | 1:3",
    ),
    first: line(
      "5, | 1:2 3:.5 1:.5 | 3:2 2 | 1:2 6, | 5,:2 5, | 1:2 3:.5 1:.5 | 3:2 2 | 5:3 | z:2",
    ),
    id: "amazing-grace",
    origin: { by: null, year: 1829 },
    pickup: 1,
    second: line(
      "3 | 5:1.5 3:.5 5:.5 3:.5 | 1:2 5, | 6,:1.5 1:.5 1:.5 6,:.5 | 5,:2 5, | 1:2 3:.5 1:.5 | 3:2 2 | 1:3",
    ),
  },
  {
    beatsPerBar: 3,
    chords: line("1:3 | 5:3 | 5:3 | 1:3 | 1:3 | 4:3 | 1:2 5:1 | 1:3"),
    first: line("5,:.5 5,:.5 | 6, 5, 1 | 7,:2 5,:.5 5,:.5 | 6, 5, 2 | 1:2"),
    id: "happy-birthday",
    origin: { by: "Mildred J. Hill", year: 1893 },
    pickup: 1,
    second: line("5,:.5 5,:.5 | 5 3 1 | 7, 6, 4:.5 4:.5 | 3 1 2 | 1:2"),
  },
] as const satisfies readonly Tune[];

export type TuneId = (typeof tunes)[number]["id"];

const byId = new Map<string, Tune>(tunes.map((tune) => [tune.id, tune]));

export function findTune(id: TuneId): Tune {
  const tune = byId.get(id);

  if (!tune) {
    throw new Error(`There is no tune ${id}`);
  }

  return tune;
}
