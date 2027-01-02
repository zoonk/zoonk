import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { TriangleAlertIcon } from "lucide-react";
import { FaceWords } from "./face-words";

type Student = {
  /** What everybody with them must know. Their own page has all of it. */
  alerts?: readonly string[];
  /** One small thing under the name, such as their minutes. */
  detail?: React.ReactNode;
  href: string;
  name: { full: string; short: string };
  /** Theirs in the class, where the school calls it by its numbers. */
  number?: number | null;
  /** What they need of whoever is looking, as it's said of them. */
  needs?: string;
  /** How far along the path they're on they are. */
  path?: { share: number };
  personId: string;
  share?: number;
};

function Alerts({ alerts }: { alerts: readonly string[] }) {
  return (
    <FaceWords>
      <span className="text-warning-text line-clamp-4 leading-3.5 font-medium wrap-anywhere">
        <TriangleAlertIcon
          aria-hidden="true"
          className="me-0.5 inline-block size-3 align-[-0.125em]"
        />
        {alerts.join(", ")}
      </span>
    </FaceWords>
  );
}

/** Students as bare faces, each a press from their own page. A face on a card is one to pick (`FaceGrid`). */
export function StudentWall({ label, students }: { label: string; students: readonly Student[] }) {
  return (
    <FaceWall aria-label={label} className="max-lg:justify-between">
      {students.map(({ alerts = [], detail, href, name, needs, number, path, personId, share }) => (
        <FaceWallPerson
          detail={
            (detail ?? number ?? null) !== null || alerts.length > 0 ? (
              <>
                {detail ?? number}
                {alerts.length > 0 && <Alerts alerts={alerts} />}
              </>
            ) : undefined
          }
          dot={needs}
          dotTone="needed"
          keepsRing={path !== undefined}
          key={personId}
          label={name.short}
          open={{ href }}
          person={{ id: personId, name: name.full }}
          share={path?.share ?? share}
        />
      ))}
    </FaceWall>
  );
}
