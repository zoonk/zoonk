"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { countLooseRecordsAction } from "@/lib/actions/required-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Requirement } from "./part-words";
import { TaskRow } from "./task-row";

/** Kept by their own name from before this course was on the company's list. */
export function LooseRow({
  company,
  loose: { people, title },
  required: { id: trainingId, title: course },
}: {
  company: string;
  loose: Requirement["loose"][number];
  required: Pick<Requirement, "id" | "title">;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);

  const why = t({
    description:
      "Kept on a record of an old training, once somebody at the company said which course it counts for. {course} is that course.",
    message: "Counts for {course}",
    values: { course },
  });

  const count = () =>
    change(() => countLooseRecordsAction({ company, input: { title, trainingId, why } }), {
      onReady: ({ added }) => {
        setIsOpen(false);

        showSuccessToast(
          t({
            description: "Records of an old training were just counted for a course.",
            message: "{count, plural, one {# record counts now} other {# records count now}}",
            values: { count: added },
          }),
        );
      },
    });

  const action = t({
    description:
      "A button. Beside records of an old training, on the page of a course: they're of this one, so whoever has them took it.",
    message: "Count them",
  });

  return (
    <>
      <TaskRow
        action={action}
        open={{ onClick: () => setIsOpen(true) }}
        picture="certificate"
        title={t({
          description:
            "A row on the page of a training: records of an old one, kept by the name {title}, may be of the same.",
          message: "Does “{title}” count for this one?",
          values: { title },
        })}
        trailing={t("{count, plural, one {# person} other {# people}}", { count: people })}
      />
      {isOpen && (
        <ConfirmDialog
          action={action}
          busy={pending}
          description={t({
            description: "Asks before the records of an old training count for a course.",
            message:
              "{count, plural, one {# person has} other {# people have}} a record of it from before. They’ll show as done here, until their record ends.",
            values: { count: people },
          })}
          onClose={() => setIsOpen(false)}
          onConfirm={count}
          title={title}
          variant="default"
        />
      )}
    </>
  );
}
