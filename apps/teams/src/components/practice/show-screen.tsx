"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { type SeenPractice } from "@zoonk/core/practice/see-practice";
import { RadioChips } from "@zoonk/learn/_components/choice-chips";
import { PageSectionTitle } from "@zoonk/learn/_components/page";
import { TaskFrame, TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { EyeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { showAction } from "./practice-actions";
import { QuietLine } from "./practice-parts";
import { ShownWords } from "./shown-words";
import { usePracticeAction } from "./use-practice-action";

export function ShowScreen({
  company,
  people,
  practice: { lines, title },
  runId,
}: {
  company: string;
  people: readonly { id: string; name: string }[];
  practice: SeenPractice;
  runId: string;
}) {
  const t = useExtracted();
  const send = usePracticeAction();
  const [toId, setToId] = useState(people[0]?.id ?? null);
  const to = people.find(({ id }) => id === toId);

  return (
    <TaskFrame
      exitHref={getCompanyPath(company, `/practice/run/${runId}`)}
      footer={
        to && (
          <TaskMainButton
            busy={send.isBusy}
            onClick={() => send.run(() => showAction({ company, runId, toId: to.id }))}
          >
            {t({
              description: "A button. Shows one practice to a colleague. {name} is the colleague.",
              message: "Show it to {name}",
              values: { name: to.name },
            })}
          </TaskMainButton>
        )
      }
      headerTitle={title}
    >
      <h1 className="text-title text-balance">{t("Who can read this?")}</h1>

      {to ? (
        <RadioChips
          label={t({
            description: "Names a choice, for screen readers: which colleague reads a practice.",
            message: "Who sees it",
          })}
          onPick={setToId}
          options={people.map((person) => ({
            label: (
              <>
                <PersonAvatar person={person} />
                {person.name}
              </>
            ),
            value: person.id,
          }))}
          value={toId}
        />
      ) : (
        <p>{t("Nobody leads your team here yet")}</p>
      )}

      {to && (
        <>
          <QuietLine icon={<EyeIcon aria-hidden="true" />}>
            {t("Only {name} reads it, for 30 days. You can take it back", { name: to.name })}
          </QuietLine>
          <section className="flex flex-col gap-4">
            <PageSectionTitle>
              {t({
                description:
                  "[shown-practice] Title over the lines of a practice a colleague will read.",
                id: "whatTheyRead",
                message: "What they get",
              })}
            </PageSectionTitle>
            <ShownWords answerLine={null} lines={lines.filter(({ isDropped }) => !isDropped)} />
          </section>
        </>
      )}
    </TaskFrame>
  );
}
