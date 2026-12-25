"use client";

import { useChange } from "@/components/use-change";
import { addLessonAction } from "@/lib/actions/training-actions";
import { getLessonEditPath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { AddPartRow } from "./course-part";
import { useCourseRefusals } from "./use-refusals";

const MAX_TITLE = 80;

/** For somebody with their own words: it opens empty, and no AI is asked. */
export function AddLesson({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { save } = useChange();
  // The same press sent again, after a line that dropped, adds no second one.
  const [requestId, setRequestId] = useState<string | null>(null);

  const title = t({
    description: "A row with a plus. Adds an empty lesson to a course, for somebody to write.",
    message: "A lesson",
  });

  return (
    <li>
      <AddPartRow onClick={() => setRequestId(crypto.randomUUID())} title={title} />
      {requestId && (
        <EditTextDialog
          label={t({
            description: "[item-name] A field: what a course is called.",
            id: "itemName",
            message: "Name",
          })}
          maxLength={MAX_TITLE}
          onClose={() => setRequestId(null)}
          onSave={(name) =>
            save(() => addLessonAction(company, { requestId, title: name, trainingId }), {
              onReady: ({ lessonId }) =>
                router.push(getLessonEditPath({ company, lessonId, trainingId })),
              refusals,
            })
          }
          saveLabel={t("Add")}
          title={title}
          value=""
        />
      )}
    </li>
  );
}
