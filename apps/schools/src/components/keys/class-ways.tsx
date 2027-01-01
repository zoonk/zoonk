"use client";

import { getStudentKeysPath } from "@/lib/class-paths";
import { makeClassCardsAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { Door, Doors } from "../look/doors";
import { StudentStack } from "../look/student-stack";
import { ClassCode } from "./class-code";
import { EmailSheet } from "./email-sheet";
import { KeyStudents } from "./key-students";
import { type SeenClassKeys } from "./use-login-card";
import { usePrintCards } from "./use-print-cards";

/** What a whole class logs in with: its code, for the board, and what goes with it, each a press away. */
export function ClassWays({ classId, keys }: { classId: string; keys: SeenClassKeys }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const { print, sheet } = usePrintCards(keys);
  const [isEmailOpen, setIsEmailOpen] = useState(false);
  const { addsEmails, code, students } = keys;
  const lockedOut = students.filter(({ isLockedOut }) => isLockedOut);
  const withEmail = students.filter(({ hasEmail }) => hasEmail);

  /** Whoever has an email needs no card, and gets one from their own row. */
  const needCards = new Set(
    students.flatMap(({ enrollmentId, hasEmail }) => (hasEmail ? [] : [enrollmentId])),
  );

  const printAll = () =>
    change(() => makeClassCardsAction({ classId }), {
      onDone: ({ cards, classCode }) =>
        print(
          cards
            .filter(({ enrollmentId }) => needCards.has(enrollmentId))
            .map((card) => ({ card, classCode })),
        ),
    });

  return (
    <>
      {lockedOut.length > 0 && <KeyStudents keys={keys} students={lockedOut} />}
      <ClassCode classId={classId} code={code} letsBackIn={lockedOut.length > 1} />
      <Doors aria-busy={pending}>
        {students.length > 0 && (
          <Door
            art={
              <StudentStack
                students={students.map(({ name, personId }) => ({
                  name: { full: name },
                  personId,
                }))}
              />
            }
            open={{ href: getStudentKeysPath(classId) }}
            title={t({
              description:
                "Opens each student's own number and the pictures they log in with, which go with their class's code.",
              message: "Their numbers and pictures",
            })}
          />
        )}
        {needCards.size > 0 && (
          <Door
            kind="papers"
            open={{ onClick: () => !pending && printAll() }}
            title={t("Print their cards")}
          />
        )}
        <Door
          kind="message"
          open={{ onClick: () => setIsEmailOpen(true) }}
          title={t("With their own email")}
        >
          {t({
            description: "How many students have an email of their own, of how many in the class.",
            message: "{count, number} of {of, number}",
            values: { count: withEmail.length, of: students.length },
          })}
        </Door>
      </Doors>
      {isEmailOpen && (
        <EmailSheet
          addsEmails={addsEmails}
          classId={classId}
          onClose={() => setIsEmailOpen(false)}
          withEmail={withEmail.length}
        />
      )}
      {sheet}
    </>
  );
}
