import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** What's in a talk's bar on the same edges as the talk, which has a column of its own from a laptop up. */
export const TALK_BAR_CLASS = "lg:max-w-column w-full lg:mx-auto lg:px-4";

/** Done, or not. What it's about is beside it, so a screen reader gets the word from `label`. */
export function GoalMark({ isDone, label }: { isDone: boolean; label?: string }) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full",
        isDone ? "bg-success text-white" : "ring-foreground/25 ring-[1.5px] ring-inset",
      )}
      role={label ? "img" : undefined}
    >
      {isDone && <CheckIcon aria-hidden="true" className="size-3 stroke-3" />}
    </span>
  );
}

/** What a good answer does: one block before anybody tried and after, when each says whether it was done. */
export function Goals({ goals }: { goals: readonly { goal: string; isDone?: boolean }[] }) {
  const t = useExtracted();

  const labelOf = (isDone: boolean) =>
    isDone
      ? t({
          description: "[completion-status] Somebody did this.",
          id: "studyItemDone",
          message: "Done",
        })
      : t({
          description: "[goal-status] Somebody hasn't done it, or hasn't passed it, so far.",
          id: "notYet",
          message: "Not yet",
        });

  return (
    <PageSection>
      <PageSectionTitle>{t("What good looks like")}</PageSectionTitle>
      <ListGroup as="ul">
        {goals.map(({ goal, isDone }) => (
          <li key={goal}>
            <ListRow>
              <ListRowLeading>
                <GoalMark
                  isDone={isDone ?? false}
                  label={isDone === undefined ? undefined : labelOf(isDone)}
                />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{goal}</ListRowTitle>
              </ListRowContent>
            </ListRow>
          </li>
        ))}
      </ListGroup>
    </PageSection>
  );
}

export function OtherPerson({ name, relation }: { name: string; relation: string }) {
  return (
    <div className="flex items-center gap-3.5">
      <PersonAvatar className="size-12 [&_span]:text-base" person={{ name }} size="default" />
      <span className="flex min-w-0 flex-col">
        <span className="font-medium">{name}</span>
        <span className="text-muted-foreground text-sm first-letter:uppercase">{relation}</span>
      </span>
    </div>
  );
}

/** One line of the other side's, a message to a row. */
export function OtherWords({ words }: { words: string }) {
  return (
    <div className="text-reading flex max-w-[85%] flex-col gap-3 self-start leading-relaxed">
      {words.split("\n").map((message, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- The messages of one line never move.
        <p className="wrap-break-word" key={index}>
          {message}
        </p>
      ))}
    </div>
  );
}

export function QuietLine({
  children,
  icon,
}: {
  children: React.ReactNode;
  icon: React.ReactNode;
}) {
  return (
    <p className="text-muted-foreground flex items-center gap-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      {icon}
      {children}
    </p>
  );
}
