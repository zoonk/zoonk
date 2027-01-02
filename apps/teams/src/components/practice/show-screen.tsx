"use client";

import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { type ShownPerson } from "@zoonk/core/teams/people/person-look-contract";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { showAction } from "./practice-actions";
import { ShownWords } from "./shown-words";
import { usePracticeAction } from "./use-practice-action";

/** Who gets it, as in any message: a face, what they get under it, and Send. */
export function ShowScreen({
  company,
  people,
  practice: { end, lines, person },
  runId,
}: {
  company: string;
  people: readonly ShownPerson[];
  practice: SeenPractice;
  runId: string;
}) {
  const t = useExtracted();
  const send = usePracticeAction();
  const [toId, setToId] = useState(people[0]?.id ?? null);
  const to = people.find(({ id }) => id === toId);
  const name = to && getFirstName(to.name);
  const how = end && end.how !== "danger" && end.how !== "dropped" ? end.how : "personLeft";

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, `/practice/run/${runId}`)}
      footer={
        name && (
          <TaskMainButton
            busy={send.isBusy}
            onClick={() => send.run(() => showAction({ company, runId, toId: to.id }))}
          >
            {t({
              description:
                "[to-student] A button. Sends what somebody wrote about a practice to the colleague who showed it. {name} is them.",
              message: "Send to {name}",
              values: { name },
            })}
          </TaskMainButton>
        )
      }
    >
      <header className="flex flex-col gap-1.5">
        <h1 className="text-title text-balance">
          {name
            ? t({
                description: "Over the colleagues somebody can show one of their practices to.",
                message: "Who do you show it to?",
              })
            : t("Nobody leads your team here yet")}
        </h1>
        {name && (
          <p className="text-muted-foreground text-sm">
            {t("Only {name} reads it, for 30 days. You can take it back.", { name })}
          </p>
        )}
      </header>
      {name && (
        <>
          <FaceWall>
            {people.map((one) => (
              <FaceWallPerson
                isPicked={one.id === toId}
                key={one.id}
                label={getFirstName(one.name)}
                open={{ onClick: () => setToId(one.id) }}
                person={toFacePerson(one)}
              />
            ))}
          </FaceWall>
          <ShownWords
            answerLine={null}
            words={{ how, lines: lines.filter(({ isDropped }) => !isDropped), person }}
          />
        </>
      )}
    </TaskFrame>
  );
}
