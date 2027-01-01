import { type seeClassKeys } from "@zoonk/core/schools/keys/class-keys";
import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import { cn } from "@zoonk/ui/lib/utils";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { TILES_CLASS, TileFace, getTileClass } from "../look/student-tile";
import { KeyPictureArt, usePictureNames } from "./key-picture";

type Student = z.output<typeof seeClassKeys.output>["students"][number];

/**
 * A class by its faces, whoever can't get in first and in amber. Each has the number the login page asks that student
 * for, and opens their own ways in.
 */
export function KeyStudents({
  onOpen,
  picturesOf,
  students,
}: {
  onOpen: (enrollmentId: string) => void;
  /** The pictures a child logs in with, while their teacher shows them. */
  picturesOf: (enrollmentId: string) => readonly KeyPicture[];
  students: readonly Student[];
}) {
  const t = useExtracted();
  const names = usePictureNames();

  return (
    <ul aria-label={t("Students")} className={TILES_CLASS}>
      {students.map(({ enrollmentId, hasEmail, isLockedOut, name, number, personId }) => {
        const pictures = picturesOf(enrollmentId);

        const alerts = isLockedOut
          ? [t({ description: "A student can't log in.", message: "Can’t get in" })]
          : [];

        return (
          <li className="contents" key={enrollmentId}>
            <button
              aria-haspopup="dialog"
              aria-label={[
                number,
                name,
                ...alerts,
                hasEmail && t("Has their own email"),
                ...pictures.map((picture) => names[picture]),
              ]
                .filter(Boolean)
                .join(", ")}
              className={cn(
                getTileClass(isLockedOut ? "outline" : "plain"),
                isLockedOut && "ring-warning",
              )}
              onClick={() => onOpen(enrollmentId)}
              type="button"
            >
              <TileFace
                alerts={alerts}
                mark={hasEmail && <MailIcon aria-hidden="true" className="text-muted-foreground" />}
                name={{ full: name, short: name }}
                number={number}
                personId={personId}
                tone="plain"
              />
              {pictures.length > 0 && (
                <span aria-hidden="true" className="flex gap-0.5 lg:gap-1.5">
                  {pictures.map((picture, index) => (
                    // oxlint-disable-next-line react/no-array-index-key -- The same picture can come twice.
                    <KeyPictureArt className="size-4 lg:size-6" key={index} name={picture} />
                  ))}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
