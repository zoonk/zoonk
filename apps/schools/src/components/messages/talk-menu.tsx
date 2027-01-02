"use client";

import { getStudentPath } from "@/lib/school-paths";
import { TaskHeaderMenu } from "@zoonk/learn/_components/task-header";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { AlarmClockIcon, ContactRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ComeBackSheet } from "../attention/come-back";

/** From a family's words to what they change: a day to come back to the child, and how to reach whoever wrote. */
export function TalkMenu({
  contactsOf,
  student,
  today,
}: {
  /** Whose phones and emails they may change. */
  contactsOf: string | null;
  /** Whom they may leave a reminder about. */
  student: { id: string; name: string } | null;
  today: string;
}) {
  const t = useExtracted();
  const [isReminding, setIsReminding] = useState(false);

  return (
    <>
      <TaskHeaderMenu>
        {student && (
          <DropdownMenuItem onClick={() => setIsReminding(true)}>
            <AlarmClockIcon aria-hidden="true" />
            {t({
              description: "[button] Writes something to do about a student on a later day.",
              message: "Reminder",
            })}
          </DropdownMenuItem>
        )}
        {contactsOf && (
          <DropdownMenuItem render={<LearnLink href={getStudentPath(contactsOf)} />}>
            <ContactRoundIcon aria-hidden="true" />
            {t({
              description: "[button] Opens a parent's phones and emails, to read or change them.",
              message: "Contacts",
            })}
          </DropdownMenuItem>
        )}
      </TaskHeaderMenu>
      {isReminding && student && (
        <ComeBackSheet onClose={() => setIsReminding(false)} student={student} today={today} />
      )}
    </>
  );
}
