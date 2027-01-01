"use client";

import { MoreMenu } from "@/components/more-menu";
import { NewMonth } from "@/components/path/new-month";
import { useChange } from "@/components/use-change";
import { startBlankAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { WRITERS_AI_PATH, getCoursePath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { FlagIcon, NotebookPenIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { useCourseRefusals } from "../use-refusals";

const MAX_TITLE = 80;

function EmptyCourse({ company, onClose }: { company: string; onClose: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { save } = useChange();
  // The same press sent again, after a line that dropped, makes no second course.
  const requestId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      label={t({
        description: "[item-name] A field: what a course is called.",
        id: "itemName",
        message: "Name",
      })}
      maxLength={MAX_TITLE}
      onClose={onClose}
      onSave={(title) =>
        save(() => startBlankAction(company, { requestId, title }), {
          onReady: ({ trainingId }) => router.push(getCoursePath({ company, trainingId })),
          refusals,
        })
      }
      saveLabel={t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
      title={t({
        description: "Starts a course with nothing in it, for somebody who writes it themselves.",
        message: "Write one yourself",
      })}
      value=""
    />
  );
}

/** What the field doesn't start: a course somebody writes themselves, and a new person's first month. */
export function CoursesMenu({
  company,
  hasSettings,
}: {
  company: string;
  /** Whoever has them finds the company's own AI there. */
  hasSettings: boolean;
}) {
  const t = useExtracted();
  const [opened, setOpened] = useState<"empty" | "month" | null>(null);
  const close = () => setOpened(null);

  return (
    <>
      <MoreMenu>
        <DropdownMenuItem onClick={() => setOpened("month")}>
          <FlagIcon aria-hidden="true" />
          {t({
            description:
              "In a menu: makes what each new person at a company gets in their first month.",
            message: "Plan a first month",
          })}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setOpened("empty")}>
          <NotebookPenIcon aria-hidden="true" />
          {t({
            description:
              "Starts a course with nothing in it, for somebody who writes it themselves.",
            message: "Write one yourself",
          })}
        </DropdownMenuItem>
        {!hasSettings && (
          <DropdownMenuItem render={<LearnLink href={getCompanyPath(company, WRITERS_AI_PATH)} />}>
            <SparklesIcon aria-hidden="true" />
            {t({
              description: "Title over what a company lets its own AI, such as Claude, do.",
              message: "Your own AI",
            })}
          </DropdownMenuItem>
        )}
      </MoreMenu>
      {opened === "empty" && <EmptyCourse company={company} onClose={close} />}
      {opened === "month" && <NewMonth company={company} onClose={close} />}
    </>
  );
}
