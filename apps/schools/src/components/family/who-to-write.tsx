"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Face } from "@/components/class/face";
import { KeptNote } from "@/components/messages/kept-note";
import { LastWhen, LastWords } from "@/components/messages/last-said";
import { getTalkPath } from "@/lib/family-paths";
import { writeToTeacherAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Teacher = { id: string; initials: string; name: string; subject: string | null };

type Written = Pick<Teacher, "id" | "initials" | "name"> & {
  at: string;
  isMine: boolean;
  isNew: boolean;
  language: string;
  talkId: string;
  words: string;
};

const MAX_WORDS = 2000;

/** A conversation there is already, with the last thing said in it. */
function WrittenRow({
  subject,
  timeZone,
  written: { at, initials, isMine, isNew, language, name, talkId, words },
}: {
  subject: string | null;
  timeZone: string;
  written: Written;
}) {
  return (
    <ListRowLink href={getTalkPath(talkId)}>
      <ListRowLeading>
        <Face initials={initials} />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>
          {name}
          {subject && <span className="text-muted-foreground font-normal">{` · ${subject}`}</span>}
        </ListRowTitle>
        <LastWords isMine={isMine} isNew={isNew} language={language} words={words} />
      </ListRowContent>
      <LastWhen at={at} isNew={isNew} timeZone={timeZone} />
    </ListRowLink>
  );
}

/**
 * Whom a family can write to about this child: everyone they already talk with, and each teacher they didn't write to
 * yet, whose tap opens the writing in the family's own language.
 */
export function WhoToWrite({
  personId,
  teachers,
  timeZone,
  written,
}: {
  personId: string;
  teachers: readonly Teacher[];
  timeZone: string;
  written: readonly Written[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [to, setTo] = useState<Teacher | null>(null);
  const [words, setWords] = useState("");

  const isWritten = new Set(written.map(({ id }) => id));

  if (teachers.length + written.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Messages")}</PageSectionTitle>
      <ListGroup>
        {written.map((one) => (
          <WrittenRow
            key={one.id}
            subject={teachers.find(({ id }) => id === one.id)?.subject ?? null}
            timeZone={timeZone}
            written={one}
          />
        ))}
        {teachers
          .filter(({ id }) => !isWritten.has(id))
          .map((teacher) => (
            <ListRowButton key={teacher.id} onClick={() => setTo(teacher)}>
              <ListRowLeading>
                <Face initials={teacher.initials} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{teacher.name}</ListRowTitle>
                {teacher.subject && <ListRowDescription>{teacher.subject}</ListRowDescription>}
              </ListRowContent>
            </ListRowButton>
          ))}
      </ListGroup>
      {to && (
        <FormSheet
          action={t("Send")}
          busy={pending}
          canSave={words.trim() !== ""}
          onClose={() => setTo(null)}
          onSubmit={() =>
            change(() => writeToTeacherAction({ personId, teacherId: to.id, words }), {
              onDone: ({ deliveryId }) => {
                setTo(null);
                setWords("");
                router.push(getTalkPath(deliveryId));
              },
            })
          }
          title={to.name}
        >
          <Textarea
            aria-label={t("Your message")}
            autoFocus
            className="min-h-32"
            maxLength={MAX_WORDS}
            onChange={(event) => setWords(event.target.value)}
            value={words}
          />
          <KeptNote />
        </FormSheet>
      )}
    </PageSection>
  );
}
