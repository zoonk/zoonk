"use client";

import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { cn } from "@zoonk/ui/lib/utils";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TILES_CLASS, TileFace, getTileClass } from "../look/student-tile";
import { KeyPictureArt, usePictureNames } from "./key-picture";
import { StudentKeysSheet } from "./student-keys-sheet";
import { type SeenClassKeys } from "./use-login-card";
import { usePrintCards } from "./use-print-cards";

export type KeyPictures = readonly { enrollmentId: string; pictures: KeyPicture[] }[];

const NOT_SHOWN: KeyPictures = [];

/**
 * Students by their faces, in amber while one can't get in. Each has the number the login page asks that student for,
 * and opens their own ways in.
 */
export function KeyStudents({
  keys,
  onChanged,
  pictures: shown = NOT_SHOWN,
  students,
}: {
  keys: SeenClassKeys;
  /** One of them may have new pictures. */
  onChanged?: () => void;
  /** What each logs in with, while their teacher shows it. */
  pictures?: KeyPictures;
  students: SeenClassKeys["students"];
}) {
  const t = useExtracted();
  const names = usePictureNames();
  const router = useRouter();
  const { print, sheet } = usePrintCards(keys);
  const [openedId, setOpenedId] = useState<string | null>(null);
  const opened = students.find(({ enrollmentId }) => enrollmentId === openedId);

  return (
    <>
      <ul aria-label={t("Students")} className={TILES_CLASS}>
        {students.map(({ enrollmentId, hasEmail, isLockedOut, name, number, personId }) => {
          const pictures = shown.find((one) => one.enrollmentId === enrollmentId)?.pictures ?? [];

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
                onClick={() => setOpenedId(enrollmentId)}
                type="button"
              >
                <TileFace
                  alerts={alerts}
                  mark={
                    hasEmail && <MailIcon aria-hidden="true" className="text-muted-foreground" />
                  }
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
      {opened && (
        <StudentKeysSheet
          onClose={() => {
            setOpenedId(null);
            onChanged?.();
            router.refresh();
          }}
          onPrint={(made) => print([made])}
          student={opened}
        />
      )}
      {sheet}
    </>
  );
}
