import { LearnLink } from "@zoonk/learn/learn-link";
import { TILES_CLASS, TileFace, getTileClass } from "../look/student-tile";

const NO_ALERTS: readonly string[] = [];

/** Grown-ups as tiles that open each one, with what tells them apart: their child, or what they do and where. */
export function AdultTiles({
  label,
  people,
}: {
  label: string;
  people: readonly { id: string; lines: readonly string[]; name: string }[];
}) {
  return (
    <ul aria-label={label} className={TILES_CLASS} data-slot="adult-tiles">
      {people.map(({ id, lines, name }) => (
        <li className="contents" key={id}>
          <LearnLink className={getTileClass("plain")} href={`/people/${id}`}>
            <TileFace
              alerts={NO_ALERTS}
              lines={lines}
              name={{ full: name, short: name }}
              personId={id}
              spoken={[name, ...lines]}
              tone="plain"
            />
          </LearnLink>
        </li>
      ))}
    </ul>
  );
}
