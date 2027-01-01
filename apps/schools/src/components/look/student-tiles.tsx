import { LearnLink } from "@zoonk/learn/learn-link";
import { TILES_CLASS, TileFace, getTileClass } from "./student-tile";

type Student = { name: { full: string; short: string }; personId: string };

/** A class as tiles that open each student. */
export function StudentTiles({
  label,
  students,
}: {
  label: string;
  students: readonly (Student & {
    alerts: readonly string[];
    href: string;
    number?: number | null;
  })[];
}) {
  return (
    <ul aria-label={label} className={TILES_CLASS} data-slot="student-tiles">
      {students.map(({ alerts, href, name, number, personId }) => (
        <li className="contents" key={personId}>
          <LearnLink
            aria-label={[number, name.full, ...alerts]
              .filter((part) => part !== null && part !== undefined)
              .join(", ")}
            className={getTileClass("plain")}
            href={href}
          >
            <TileFace
              alerts={alerts}
              name={name}
              number={number}
              personId={personId}
              tone="plain"
            />
          </LearnLink>
        </li>
      ))}
    </ul>
  );
}
