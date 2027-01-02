"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { DaySheet } from "@/components/given/day-sheet";
import { useGivenTitle } from "@/components/given/given-title";
import { useGivenRefusals } from "@/components/given/use-given-refusals";
import { useStop } from "@/components/given/use-stop";
import { useChange } from "@/components/use-change";
import { changeTheirDayAction, takeBackAction } from "@/lib/actions/given-actions";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GivenSheet } from "./given-sheet";
import { type Work } from "./their-work";

function TakeBackTheirs({
  company,
  name,
  onClose,
  title,
  work: { id: workId, state },
}: {
  company: string;
  name: string;
  onClose: () => void;
  title: string;
  work: Work;
}) {
  const t = useExtracted();
  const refusals = useGivenRefusals();
  const { change, pending } = useChange();
  const firstName = getFirstName(name);
  const isStarted = state === "started";

  return (
    <ConfirmDialog
      action={t({
        description: "[button] A button. Takes back what was given.",
        message: "Take it back",
      })}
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

function TheirDay({
  company,
  name,
  onClose,
  title,
  today,
  work,
}: {
  company: string;
  name: string;
  onClose: () => void;
  title: string;
  today: Date;
  work: Work;
}) {
  const t = useExtracted();
  const refusals = useGivenRefusals();
  const { change, pending } = useChange();

  return (
    <DaySheet
      busy={pending}
      day={{ dueInDays: null, dueInMonths: null, dueOn: work.dueOn }}
      note={t({
        description:
          "Under a new day for something one person has to do. Whoever else has it keeps their day.",
        message: "Only {name}’s day changes.",
        values: { name: getFirstName(name) },
      })}
      onClose={onClose}
      onSave={(when) =>
        change(
          () =>
            changeTheirDayAction(company, {
              day: when.kind === "day" || when.kind === "week" ? when.day : null,
              workId: work.id,
            }),
          { onReady: onClose, refusals },
        )
      }
      title={title}
      today={today}
    />
  );
}

/** What can be done about one thing somebody has to do. */
export function WorkSheet({
  company,
  name,
  onClose,
  today,
  work,
}: {
  company: string;
  name: string;
  onClose: () => void;
  today: Date;
  work: Work;
}) {
  const title = useGivenTitle()(work);
  const stop = useStop({ assignmentId: work.assignmentId, company, title });
  const [step, setStep] = useState<"day" | "rows" | "takeBack">("rows");
  const askBack = work.by === "name" ? () => setStep("takeBack") : stop.ask;
  const takeBack = work.canTakeBack ? askBack : undefined;
  const about = { company, name, onClose, title, work };

  if (step === "day") {
    return <TheirDay {...about} today={today} />;
  }

  if (step === "takeBack") {
    return <TakeBackTheirs {...about} />;
  }

  return (
    <>
      <GivenSheet
        busy={stop.pending}
        onClose={onClose}
        onDay={work.kind === "language" ? undefined : () => setStep("day")}
        onTakeBack={takeBack}
        title={title}
      />
      {stop.dialog}
    </>
  );
}
