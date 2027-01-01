import { LearnLink } from "@zoonk/learn/learn-link";
import { TILES_CLASS, TileFace, getTileClass } from "../look/student-tile";

const NO_ALERTS: readonly string[] = [];

/** Grown-ups as tiles that open each one, with one thing that tells them apart: their child, or what they do. */
export function AdultTiles({
  label,
  people,
}: {
  label: string;
  people: readonly { id: string; line: string; name: string }[];
}) {
  return (
    <ul aria-label={label} className={TILES_CLASS} data-slot="adult-tiles">
      {people.map(({ id, line, name }) => (
        <li className="contents" key={id}>
          <LearnLink
            aria-label={[name, line].filter(Boolean).join(", ")}
            className={getTileClass("plain")}
            href={`/people/${id}`}
          >
            <TileFace
              alerts={NO_ALERTS}
              line={line}
              name={{ full: name, short: name }}
              personId={id}
              tone="plain"
            />
          </LearnLink>
        </li>
      ))}
    </ul>
  );
}
