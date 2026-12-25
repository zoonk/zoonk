"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Face } from "@/components/class/face";
import { KeptNote } from "@/components/messages/kept-note";
import { getTalkPath } from "@/lib/family-paths";
import { writeToTeacherAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Teacher = { id: string; initials: string; name: string; subject: string | null };

const MAX_WORDS = 2000;

/** Whom a family can write to about this child. A tap opens the writing, in the family's own language. */
export function TheirTeachers({
  personId,
  teachers,
}: {
  personId: string;
  teachers: readonly Teacher[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const [to, setTo] = useState<Teacher | null>(null);
  const [words, setWords] = useState("");

  if (teachers.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>{t("Write to a teacher")}</PageSectionTitle>
      <ListGroup>
        {teachers.map((teacher) => (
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
