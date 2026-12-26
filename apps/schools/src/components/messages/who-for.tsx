"use client";

import { Choices } from "@/components/app/choices";
import { PickStudents } from "@/components/app/pick-students";
import { type seeRecipients } from "@zoonk/core/schools/messages/find-recipients";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { type z } from "zod";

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
  const isGone = who !== ALL && who !== SOME && groups.every(({ id }) => id !== who);

  const title = t({
    description: "Picks one or a few students whose families get a message.",
    message: "Pick students",
  });

  return (
    <div className="flex flex-col gap-3">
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
        <PickStudents
          active={who === SOME}
          ids={[...picked]}
          label={title}
          onPick={(ids) => {
            onPick(new Set(ids));
            onWho(SOME);
          }}
          students={students.map(({ name, personId }) => ({ id: personId, name }))}
        />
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
      {isGone && (
        <p className="text-destructive-text text-sm" role="status">
          {t("This class changed. Look at who it’s for again.")}
        </p>
      )}
    </div>
  );
}
