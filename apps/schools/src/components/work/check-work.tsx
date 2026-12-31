"use client";

import { type ToCheck } from "@zoonk/core/schools/work/check-work";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SchoolLink } from "../app/school-link";
import { CheckText } from "../writing/check-text";
import { CheckAnswer, CheckHandIn } from "./check-hand-in";
import { getItemKey } from "./checked";
import { type CheckQueue, useCheckQueue } from "./use-check-queue";

function AllChecked({ exitHref, undo }: { exitHref: string } & Pick<CheckQueue, "undo">) {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref={exitHref}
      footer={
        <TaskActions>
          <EnterLink href={exitHref} link={SchoolLink}>
            {t({ description: "[button] Leaves a screen where nothing is left.", message: "Done" })}
          </EnterLink>
        </TaskActions>
      }
      headerEnd={
        undo && (
          <Button
            aria-label={t("Undo the last one")}
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={undo}
            size="icon-bar"
            variant="ghost"
          />
        )
      }
    >
      <div className="m-auto flex flex-col items-center gap-6 text-center">
        <span className="bg-success text-background grid size-24 place-items-center rounded-full forced-color-adjust-none">
          <CheckIcon aria-hidden="true" className="size-12" strokeWidth={2.5} />
        </span>
        <h1 className="text-3xl font-semibold tracking-tight">{t("All checked")}</h1>
      </div>
    </TaskFrame>
  );
}

/** A pile of work, one student to a screen and one thing to judge at a time. */
export function CheckWork({
  exitHref,
  toCheck: { items, prompt, rubric, timeZone },
}: {
  exitHref: string;
  toCheck: ToCheck;
}) {
  const queue = useCheckQueue(items);
  const { item } = queue;

  if (!item) {
    return <AllChecked exitHref={exitHref} undo={queue.undo} />;
  }

  const shown = { exitHref, item, queue };
  const key = getItemKey(item);

  if (item.answer) {
    return <CheckAnswer {...shown} answer={item.answer} key={key} />;
  }

  return item.writing ? (
    <CheckText {...shown} key={key} rubric={rubric} timeZone={timeZone} writing={item.writing} />
  ) : (
    <CheckHandIn {...shown} key={key} prompt={prompt} />
  );
}
