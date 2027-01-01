"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { type seeRecipients } from "@zoonk/core/schools/messages/find-recipients";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { Toggle } from "@zoonk/ui/components/toggle";
import { ChevronsUpDownIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { ClassCircle } from "../look/class-circle";

export type Recipients = z.output<typeof seeRecipients.output>;
type Group = Recipients["groups"][number];

export const ALL = "all";
export const SOME = "some";

/** The students whose button is on, by the list as it is now: nobody once their group is gone. */
export function listChosen({
  picked,
  recipients: { groups, students },
  who,
}: {
  picked: ReadonlySet<string>;
  recipients: Recipients;
  who: string;
}): ReadonlySet<string> {
  if (who === SOME) {
    return picked;
  }

  return new Set(
    who === ALL
      ? students.map(({ personId }) => personId)
      : groups.find(({ id }) => id === who)?.personIds,
  );
}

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

/** Everybody, a group the class's own records suggest, or the ones pressed. */
function WhoForSheet({
  onClose,
  onDone,
  recipients,
  start,
}: {
  onClose: () => void;
  onDone: (chosen: { picked: ReadonlySet<string>; who: string }) => void;
  recipients: Recipients;
  start: { picked: ReadonlySet<string>; who: string };
}) {
  const t = useExtracted();
  const nameGroup = useGroupName();
  const [draft, setDraft] = useState(start);
  const { groups, students } = recipients;
  const chosen = listChosen({ ...draft, recipients });

  const press = (personId: string) => {
    // From everybody, the first press starts over with that one: it's shorter than taking out all the others.
    const next = new Set(draft.who === ALL ? [] : chosen);

    if (next.has(personId)) {
      next.delete(personId);
    } else {
      next.add(personId);
    }

    setDraft({ picked: next, who: SOME });
  };

  const views = [
    {
      id: ALL,
      label: t({
        description: "A message goes to every family of one class. {count} is how many students.",
        message: "All {count, number}",
        values: { count: students.length },
      }),
    },
    ...groups.map((group) => ({ id: group.id, label: nameGroup(group) })),
  ];

  return (
    <FormSheet
      action={t({ description: "[button] Closes a choice that's been made.", message: "Done" })}
      busy={false}
      canSave={chosen.size > 0}
      onClose={onClose}
      onSubmit={() => onDone(draft)}
      title={t({
        description: "Over a class's students, to pick whose families get a message.",
        message: "Whose families?",
      })}
    >
      <div className="flex flex-wrap gap-2">
        {views.map(({ id, label }) => (
          <Toggle
            className="max-w-full"
            key={id}
            onPressedChange={() => setDraft({ picked: new Set(), who: id })}
            pressed={draft.who === id}
            size="lg"
            variant="outline"
          >
            <span className="truncate">{label}</span>
          </Toggle>
        ))}
      </div>
      <FaceWall className="justify-between">
        {students.map(({ fullName, name, personId }) => (
          <FaceWallPerson
            isPicked={chosen.has(personId)}
            key={personId}
            label={name}
            open={{ onClick: () => press(personId) }}
            person={{ id: personId, name: fullName }}
          />
        ))}
      </FaceWall>
    </FormSheet>
  );
}

/** Who gets it, over the box and all the way to the button. A press changes it. */
export function WhoFor({
  onChange,
  picked,
  recipients,
  who,
}: {
  onChange: (chosen: { picked: ReadonlySet<string>; who: string }) => void;
  picked: ReadonlySet<string>;
  recipients: Recipients;
  who: string;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const [isOpen, setIsOpen] = useState(false);
  const { className, groups, students } = recipients;
  const chosen = listChosen({ picked, recipients, who });
  const people = students.filter(({ personId }) => chosen.has(personId));
  const reached = people.filter(({ adults }) => adults.length > 0);
  const isGone = who !== ALL && who !== SOME && groups.every(({ id }) => id !== who);

  return (
    <div className="flex flex-col gap-3">
      <button
        aria-haspopup="dialog"
        className="bg-muted/70 hover:bg-muted press focus-visible:ring-ring/50 flex min-w-0 items-center gap-3 rounded-xl px-4 py-3 text-start outline-none focus-visible:ring-[3px]"
        onClick={() => setIsOpen(true)}
        type="button"
      >
        <span className="text-foreground shrink-0">
          <ClassCircle isNamed name={className} size={44} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="font-semibold">
            {t({
              description: "How many families a message goes to.",
              message: "{count, plural, one {# family} other {# families}}",
              values: { count: reached.length },
            })}
          </span>
          <span className="text-muted-foreground line-clamp-2 text-sm">
            {who === ALL
              ? t({
                  description: "A message went to every family of one class, such as 7B.",
                  message: "All of {name}",
                  values: { name: className },
                })
              : format.list(people.map(({ name }) => name))}
          </span>
        </span>
        <FaceStack
          isNamed
          most={3}
          people={people
            .slice(0, 3)
            .map(({ fullName, personId }) => ({ id: personId, name: fullName }))}
          size={32}
        />
        <ChevronsUpDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      </button>
      {isGone && (
        <p className="text-destructive-text text-sm" role="status">
          {t("This class changed. Look at who it’s for again.")}
        </p>
      )}
      {isOpen && (
        <WhoForSheet
          onClose={() => setIsOpen(false)}
          onDone={(next) => {
            onChange(next);
            setIsOpen(false);
          }}
          recipients={recipients}
          start={{ picked, who }}
        />
      )}
    </div>
  );
}
