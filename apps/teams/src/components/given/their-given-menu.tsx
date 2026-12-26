"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { changeTheirDayAction, takeBackAction } from "@/lib/actions/given-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { DaySheet } from "./day-sheet";
import { GivenMenu } from "./given-menu";
import { useGivenRefusals } from "./use-given-refusals";
import { useStop } from "./use-stop";

type TheirWork = {
  assignmentId: string;
  by: "everyone" | "firstMonth" | "name" | "team";
  canTakeBack: boolean;
  dueOn: Date | null;
  id: string;
  isStarted: boolean;
};

function TakeBackTheirs({
  company,
  name,
  onClose,
  title,
  work: { id: workId, isStarted },
}: {
  company: string;
  name: string;
  onClose: () => void;
  title: string;
  work: TheirWork;
}) {
  const t = useExtracted();
  const refusals = useGivenRefusals();
  const { change, pending } = useChange();
  const firstName = getFirstName(name);

  return (
    <ConfirmDialog
      action={t({ description: "A button. Takes back what was given.", message: "Take it back" })}
      busy={pending}
      description={
        isStarted
          ? t({
              description:
                "What happens when something is taken back from somebody who already started it.",
              message: "{name} started it, so they can finish. It won’t come around again.",
              values: { name: firstName },
            })
          : t({
              description: "What happens when something is taken back from somebody.",
              message: "It leaves {name}’s list. They haven’t started it.",
              values: { name: firstName },
            })
      }
      onClose={onClose}
      onConfirm={() =>
        change(() => takeBackAction(company, { workId }), {
          onReady: ({ stillHasIt }) => {
            onClose();

            if (stillHasIt && !isStarted) {
              showSuccessToast(
                t({
                  description:
                    "Something was taken back from somebody whose team was given the same thing.",
                  message: "{name} still has it, since their team gets it too",
                  values: { name: firstName },
                }),
              );
            }
          },
          refusals,
        })
      }
      title={t({
        description:
          "People stop having something they were given. {who} is a team, some names or “everyone”.",
        message: "Take {title} back from {who}?",
        values: { title, who: firstName },
      })}
    />
  );
}

export function TheirGivenMenu({
  company,
  hasDay,
  name,
  title,
  today,
  work,
}: {
  company: string;
  hasDay: boolean;
  name: string;
  title: string;
  today: Date;
  work: TheirWork;
}) {
  const t = useExtracted();
  const refusals = useGivenRefusals();
  const stop = useStop({ assignmentId: work.assignmentId, company, title });
  const { change, pending } = useChange();
  const [open, setOpen] = useState<"day" | "takeBack" | null>(null);
  const takeBack = work.by === "name" ? () => setOpen("takeBack") : stop.ask;

  return (
    <>
      <GivenMenu
        busy={stop.pending}
        onDay={hasDay ? () => setOpen("day") : undefined}
        onTakeBack={work.canTakeBack ? takeBack : undefined}
        title={title}
      />
      {open === "day" && (
        <DaySheet
          busy={pending}
          day={{ dueInDays: null, dueInMonths: null, dueOn: work.dueOn }}
          note={t({
            description:
              "Under a new day for something one person has to do. Whoever else has it keeps their day.",
            message: "Only {name}’s day changes.",
            values: { name: getFirstName(name) },
          })}
          onClose={() => setOpen(null)}
          onSave={(when) =>
            change(
              () =>
                changeTheirDayAction(company, {
                  day: when.kind === "day" || when.kind === "week" ? when.day : null,
                  workId: work.id,
                }),
              { onReady: () => setOpen(null), refusals },
            )
          }
          title={title}
          today={today}
        />
      )}
      {open === "takeBack" && (
        <TakeBackTheirs
          company={company}
          name={name}
          onClose={() => setOpen(null)}
          title={title}
          work={work}
        />
      )}
      {stop.dialog}
    </>
  );
}
