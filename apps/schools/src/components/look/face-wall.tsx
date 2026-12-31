import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useExtracted } from "next-intl";
import { TILES_CLASS, TileFace, getTileClass } from "./student-tile";

type Student = { name: { full: string; short: string }; personId: string };

type WallStudent = Student & {
  href?: string;
  /** How much of it they did, for the one thing the page is about. */
  share?: number;
  /** `seen` came in and was read, `waiting` came in and waits, and nothing is said of who hasn't. */
  state?: "seen" | "waiting";
};

/** Everybody a thing was given to, by where they are with it. */
export function StudentWall({ students }: { students: readonly WallStudent[] }) {
  const t = useExtracted();

  const waits = t({
    description: "Said by a screen reader after a student's name: their work waits to be read.",
    message: "to check",
  });

  return (
    <FaceWall className="max-lg:justify-between">
      {students.map(({ href, name, personId, share, state }) => (
        <FaceWallPerson
          dot={state === "waiting" ? waits : undefined}
          key={personId}
          label={name.short}
          open={href ? { href } : undefined}
          person={{ id: personId, name: name.full }}
          share={share}
          state={state === "seen" ? "done" : undefined}
        />
      ))}
    </FaceWall>
  );
}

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
