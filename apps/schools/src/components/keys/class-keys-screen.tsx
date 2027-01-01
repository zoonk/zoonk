"use client";

import { makeClassCardsAction, openClassPicturesAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { type seeClassKeys } from "@zoonk/core/schools/keys/class-keys";
import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardToPrint } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { EyeIcon, EyeOffIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { CardsToPrint } from "../invite/invitation-cards";
import { KeyStudents } from "./key-students";
import { StudentKeysSheet } from "./student-keys-sheet";
import { useLoginCard } from "./use-login-card";
import { WaysIn } from "./ways-in";

export type SeenClassKeys = z.output<typeof seeClassKeys.output>;
type ClassPictures = { enrollmentId: string; pictures: KeyPicture[] }[];

export function ClassKeysScreen({ classId, keys }: { classId: string; keys: SeenClassKeys }) {
  const t = useExtracted();
  const router = useRouter();
  const { change: makeCards, pending: isMakingCards } = useChange();
  const { change: findPictures, pending: isFindingPictures } = useChange();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [pictures, setPictures] = useState<ClassPictures>([]);
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);
  const { addsEmails, className, code, school, students } = keys;
  const toCard = useLoginCard(students);
  const opened = students.find(({ enrollmentId }) => enrollmentId === openedId);
  const lockedOut = students.filter(({ isLockedOut }) => isLockedOut);
  const others = students.filter(({ isLockedOut }) => !isLockedOut);

  const byEmail = students.filter(({ hasEmail }) => hasEmail);
  const haveAllEmails = students.length > 0 && byEmail.length === students.length;

  /** Whoever has an email needs no card, and gets one from their own row. */
  const needCards = new Set(
    students.flatMap(({ enrollmentId, hasEmail }) => (hasEmail ? [] : [enrollmentId])),
  );

  const printAll = () =>
    makeCards(() => makeClassCardsAction({ classId }), {
      onDone: ({ cards, classCode }) =>
        setPrinting(
          cards
            .filter(({ enrollmentId }) => needCards.has(enrollmentId))
            .map((card) => toCard({ card, classCode })),
        ),
    });

  const showPictures = () =>
    findPictures(() => openClassPicturesAction({ classId }), {
      onDone: (data) => setPictures(data.students),
    });

  const hasPictures = students.some(({ way }) => way === "pictures");

  return (
    <>
      <WaysIn
        addsEmails={addsEmails}
        classId={classId}
        code={code}
        letsBackIn={lockedOut.length > 1}
        students={students.length}
        withEmail={byEmail.length}
      />
      <KeyStudents
        onOpen={setOpenedId}
        picturesOf={(id) =>
          pictures.find(({ enrollmentId }) => enrollmentId === id)?.pictures ?? []
        }
        students={[...lockedOut, ...others]}
      />
      {!haveAllEmails && (
        <BottomBar>
          <BottomBarActions
            secondary={
              hasPictures && (
                <Button
                  aria-pressed={pictures.length > 0}
                  busy={isFindingPictures}
                  icon={
                    pictures.length > 0 ? (
                      <EyeOffIcon aria-hidden="true" />
                    ) : (
                      <EyeIcon aria-hidden="true" />
                    )
                  }
                  onClick={() => (pictures.length > 0 ? setPictures([]) : showPictures())}
                  size="lg"
                  type="button"
                  variant="outline"
                >
                  {pictures.length > 0 ? t("Hide their pictures") : t("Show their pictures")}
                </Button>
              )
            }
          >
            <Button
              busy={isMakingCards}
              icon={<PrinterIcon aria-hidden="true" />}
              onClick={printAll}
              size="lg"
              type="button"
              // Until there's a code, making it is the page's one button.
              variant={code ? "default" : "outline"}
            >
              {t("Print their cards")}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
      {opened && (
        <StudentKeysSheet
          onClose={() => {
            setOpenedId(null);
            setPictures([]);
            router.refresh();
          }}
          onPrint={(made) => setPrinting([toCard(made)])}
          student={opened}
        />
      )}
      <CardsToPrint
        cards={printing}
        onDone={() => {
          setPrinting(null);
          router.refresh();
        }}
        school={school}
        title={className}
      />
    </>
  );
}
