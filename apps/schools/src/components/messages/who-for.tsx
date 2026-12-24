"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { type seeRecipients } from "@zoonk/core/schools/messages/find-recipients";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";

export type Recipients = z.output<typeof seeRecipients.output>;
type Group = Recipients["groups"][number];

export const ALL = "all";
export const SOME = "some";

/** "15 in 7B who didn't answer “Bring a jar”", from what they have in common. */
function useGroupName() {
  const t = useExtracted();

  return ({ personIds: { length: count }, title, why }: Group): string => {
    if (why === "away") {
      return t({
        description: "Students who aren't at school today, as people to write to.",
        message: "{count, plural, one {# away today} other {# away today}}",
        values: { count },
      });
    }

    return why === "notHandedIn"
      ? t({
          description: "Students who didn't hand in one piece of work, as people to write to.",
          message: "{count, number} without “{title}”",
          values: { count, title: title ?? "" },
        })
      : t({
          description:
            "Students whose family didn't answer an earlier message, as people to write to.",
          message: "{count, number} haven’t answered “{title}”",
          values: { count, title: title ?? "" },
        });
  };
}

function PickStudents({
  onToggle,
  picked,
  students,
}: {
  onToggle: (personId: string) => void;
  picked: ReadonlySet<string>;
  students: Recipients["students"];
}) {
  const t = useExtracted();

  return (
    <div aria-label={t("Students")} className="flex flex-wrap gap-2" role="group">
      {students.map(({ name, personId }) => (
        <Toggle
          key={personId}
          onPressedChange={() => onToggle(personId)}
          pressed={picked.has(personId)}
          size="lg"
          variant="outline"
        >
          {name}
        </Toggle>
      ))}
    </div>
  );
}

/** Whose families it's for: a group the class's own records suggest, some students, or everyone. */
export function WhoFor({
  onPick,
  onWho,
  picked,
  recipients: { className, groups, students },
  who,
}: {
  onPick: (picked: ReadonlySet<string>) => void;
  onWho: (who: string) => void;
  picked: ReadonlySet<string>;
  recipients: Recipients;
  who: string;
}) {
  const t = useExtracted();
  const nameGroup = useGroupName();

  const [draft, setDraft] = useState<ReadonlySet<string> | null>(null);

  const title = t({
    description: "Picks one or a few students whose families get a message.",
    message: "Pick students",
  });

  return (
    <div className="flex flex-col gap-4">
      <Choices label={t("Who needs this?")}>
        {groups.map((one) => (
          <Toggle
            key={one.id}
            onPressedChange={() => onWho(one.id)}
            pressed={who === one.id}
            className="max-w-full"
            size="lg"
            variant="outline"
          >
            <span className="truncate">{nameGroup(one)}</span>
          </Toggle>
        ))}
        <Toggle
          aria-haspopup="dialog"
          onPressedChange={() => setDraft(picked)}
          pressed={who === SOME}
          size="lg"
          variant="outline"
        >
          {title}
        </Toggle>
        <Toggle
          onPressedChange={() => onWho(ALL)}
          pressed={who === ALL}
          size="lg"
          variant="outline"
        >
          {t({
            description: "A message went to every family of one class, such as 7B.",
            message: "All of {name}",
            values: { name: className },
          })}
        </Toggle>
      </Choices>
      {draft && (
        <FormSheet
          busy={false}
          canSave={draft.size > 0}
          onClose={() => setDraft(null)}
          onSubmit={() => {
            onPick(draft);
            onWho(SOME);
            setDraft(null);
          }}
          title={title}
        >
          <PickStudents
            onToggle={(personId) => {
              const next = new Set(draft);

              if (next.has(personId)) {
                next.delete(personId);
              } else {
                next.add(personId);
              }

              setDraft(next);
            }}
            picked={draft}
            students={students}
          />
        </FormSheet>
      )}
    </div>
  );
}
