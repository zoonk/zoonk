"use client";

import { PersonPicker } from "@/components/people/person-picker";
import { useChange } from "@/components/use-change";
import { findAnswerersAction, saveLawPartAction } from "@/lib/actions/required-actions";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { LeadSheet } from "./lead-sheet";
import { type Said } from "./part-sheet-contract";
import { type Part, type PartRow, useWhereTheyWork } from "./part-words";
import { PolicySheet } from "./policy-sheet";
import { useWhyAsked } from "./use-why-asked";
import { WordsSheet } from "./words-sheet";

function ExampleLink({ template }: Pick<PartRow, "template">) {
  const t = useExtracted();

  return (
    template && (
      <a
        className="hit-area relative self-start text-sm font-medium underline underline-offset-4"
        href={template.url}
        rel="noreferrer"
        target="_blank"
      >
        {t({
          description:
            "A link to a government's own model of a policy or plan, for a company that has none.",
          message: "Start from the official one",
        })}
      </a>
    )
  );
}

export function PartSheet({
  company,
  isAsked = false,
  onClose,
  onLater,
  onSaved = onClose,
  part,
  row,
  step,
  trainingId,
}: {
  company: string;
  /** On the way to giving the course, where nothing around it says what the answer is for. */
  isAsked?: boolean;
  onClose: () => void;
  onLater?: () => void;
  /** With whoever was just picked, for a sheet that's kept while the page under it changes. */
  onSaved?: (picked?: Partial<Pick<Part, "answerer" | "otherAnswerer">>) => void;
  part: Part;
  row: PartRow;
  /** Which of how many questions this is. */
  step?: { at: number; of: number };
  trainingId: string;
}) {
  const { id, label, mayStayOnPaper = false, template } = row;
  const t = useExtracted();
  const { change, pending } = useChange();
  const whyAsked = useWhyAsked();
  const whereTheyWork = useWhereTheyWork(part);

  const save = (said: Said, picked?: Parameters<typeof onSaved>[0]) =>
    change(() => saveLawPartAction({ company, input: { ...said, trainingId } }), {
      onReady: () => onSaved(picked),
      refusals: {
        samePerson: t({
          description: "Somebody picked one person for both places that answer questions.",
          message: "Pick two different people, so nobody has to ask the one it’s about.",
        }),
        stillNeeded: t({
          description: "Somebody emptied something a course that's being given needs.",
          message: "The course needs this while people take it. Change the words instead.",
        }),
      },
    });

  const later = onLater && (
    <Button disabled={pending} onClick={onLater} size="lg" type="button" variant="outline">
      {t({ description: "[button] Leaves a step for another day.", message: "Later" })}
    </Button>
  );

  const place =
    step && step.of > 1
      ? t({
          description:
            "Which question somebody is at, of the few a company answers on the way to giving a course.",
          message: "{at, number} of {of, number}",
          values: { at: step.at, of: step.of },
        })
      : null;

  if (id === "answerer" || id === "otherAnswerer") {
    return (
      <PersonPicker
        busy={pending}
        company={company}
        find={findAnswerersAction}
        later={later}
        onClose={onClose}
        onPick={(person) =>
          id === "answerer"
            ? save({ answererId: person.id }, { answerer: person })
            : save({ otherAnswererId: person.id }, { otherAnswerer: person })
        }
        title={label}
        withoutId={(id === "answerer" ? part.otherAnswerer : part.answerer)?.id}
      >
        {(place || later) && (
          <p className="text-muted-foreground text-sm">
            {[
              place,
              later &&
                t({
                  description:
                    "Over a list of people, to pick a second one who answers questions about a course. “The other” is the first one.",
                  message: "For whoever can’t ask the other, since it may be about them.",
                }),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
        )}
      </PersonPicker>
    );
  }

  const sheet = {
    busy: pending,
    example: <ExampleLink template={template} />,
    label,
    later,
    onClose,
    onSave: (said: Said) => save(said),
    part,
    ...(isAsked && { description: [place, whyAsked(row)].filter(Boolean).join(" · ") }),
  };

  if (id === "policy") {
    return (
      <PolicySheet
        {...sheet}
        company={company}
        hasModel={template !== undefined}
        source={template?.name}
        trainingId={trainingId}
      />
    );
  }

  return id === "technicalLead" ? (
    <LeadSheet {...sheet} />
  ) : (
    <WordsSheet
      {...sheet}
      id={id}
      mayStayOnPaper={mayStayOnPaper}
      start={id === "workplaces" ? whereTheyWork : undefined}
    />
  );
}
