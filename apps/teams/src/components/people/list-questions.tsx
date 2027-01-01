"use client";

import { SettleCard } from "@/components/look/settle-card";
import { useChange } from "@/components/use-change";
import { writeListEmailsAction } from "@/lib/actions/company-actions";
import { type getPeopleList } from "@zoonk/core/teams/joining/import-people";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useNames } from "./use-names";

export type PeopleList = Extract<
  Awaited<ReturnType<typeof getPeopleList>>,
  { status: "ready" }
>["data"];

type Doubt = PeopleList["teamDoubts"][number];
type Namesake = PeopleList["namesakes"][number];
type NoEmail = PeopleList["needEmail"][number];
type Gone = PeopleList["missing"][number];

const FACE_SIZE = 48;

/** A team on a list that's almost another, which can be a slip. */
export function SameTeamCard({
  doubt: { people, sameAs, team },
  onAnswer,
}: {
  doubt: Doubt;
  onAnswer: (isSame: boolean) => void;
}) {
  const t = useExtracted();
  const toNames = useNames();

  return (
    <SettleCard
      line={toNames(people)}
      title={t({
        description: "A question about two names of teams on a list, one of which may be a slip.",
        message: "Is “{team}” the same team as “{other}”?",
        values: { other: sameAs, team },
      })}
    >
      <Button onClick={() => onAnswer(false)} size="lg" variant="outline">
        {t({ description: "[pass-option] Answers a question with yes or no.", message: "No" })}
      </Button>
      <Button onClick={() => onAnswer(true)} size="lg">
        {t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })}
      </Button>
    </SettleCard>
  );
}

/** Somebody typed by a name the company has already, beside another email. */
export function SamePersonCard({
  namesake: { email, person },
  onAnswer,
}: {
  namesake: Namesake;
  onAnswer: (isSame: boolean) => void;
}) {
  const t = useExtracted();

  return (
    <SettleCard
      line={t({
        description:
          "Under a question on whether two people with the same name are one person. {email} is the email we have and {other} the one somebody just typed.",
        message: "You have {email}, and typed {other}",
        values: { email: person.email, other: email },
      })}
      picture={<PersonFace isNamed person={person} size={FACE_SIZE} />}
      title={t({
        description:
          "A question with yes or no: somebody typed a person by the name of one who's at the company already, with another email.",
        message: "Is this the same {name}?",
        values: { name: person.name },
      })}
    >
      <Button onClick={() => onAnswer(false)} size="lg" variant="outline">
        {t({ description: "[pass-option] Answers a question with yes or no.", message: "No" })}
      </Button>
      <Button onClick={() => onAnswer(true)} size="lg">
        {t({ description: "[pass-option] Answers a question with yes or no.", message: "Yes" })}
      </Button>
    </SettleCard>
  );
}

/** Somebody a list leaves out until they have an email of their own. */
export function EmailCard({
  company,
  listId,
  more,
  onLeaveAll,
  onLeaveOut,
  onSaved,
  person,
}: {
  company: string;
  listId: string;
  /** How many others have none. */
  more: number;
  onLeaveAll: () => void;
  onLeaveOut: () => void;
  onSaved?: () => void;
  person: NoEmail;
}) {
  const t = useExtracted();
  const formId = useId();
  const { isOf, name, row, written } = person;
  const { change, pending } = useChange();
  // Somebody else's address is never theirs to start from, and one with a slip is.
  const [email, setEmail] = useState(isOf ? "" : (written ?? ""));
  const isFresh = email.trim() !== "" && email.trim().toLowerCase() !== written?.toLowerCase();

  const getWrong = () => {
    if (isOf) {
      return t({
        description:
          "Under somebody's name on a list, whose email there belongs to another person. {name} is that other person.",
        message: "{email} is {name}’s",
        values: { email: written ?? "", name: isOf },
      });
    }

    return (
      written &&
      t({
        description: "Under a field with an email from a list that has a slip in it.",
        message: "This email isn’t complete",
      })
    );
  };

  return (
    <SettleCard
      asks
      line={getWrong()}
      picture={<PersonFace isNamed person={{ id: row, name }} size={FACE_SIZE} />}
      title={t({
        description:
          "A question about somebody on a list who has no email of their own there. {name} is them.",
        message: "What’s {name}’s work email?",
        values: { name },
      })}
    >
      <form
        className="w-full"
        id={formId}
        onSubmit={(event) => {
          event.preventDefault();

          if (isFresh) {
            change(
              () => writeListEmailsAction(company, { emails: { [String(row)]: email }, listId }),
              { onReady: onSaved },
            );
          }
        }}
      >
        <Input
          aria-label={t({ description: "A field for a coworker's email.", message: "Work email" })}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          className="bg-background max-w-md"
          inputMode="email"
          onChange={(event) => setEmail(event.target.value)}
          spellCheck={false}
          value={email}
        />
      </form>
      <Button busy={pending} disabled={!isFresh} form={formId} size="lg" type="submit">
        {t("Save")}
      </Button>
      <Button disabled={pending} onClick={onLeaveOut} size="lg" variant="outline">
        {t({
          description: "A button. Somebody on a list isn't added to the company.",
          message: "Leave out",
        })}
      </Button>
      {more > 0 && (
        <Button disabled={pending} onClick={onLeaveAll} size="lg" variant="ghost">
          {t({
            description:
              "A button. Everybody on a list who has no email isn't added to the company. {count} is how many they are.",
            message: "Leave out all {count, number}",
            values: { count: more + 1 },
          })}
        </Button>
      )}
    </SettleCard>
  );
}

/** Whoever the company has and a new list of everybody doesn't. They stay unless somebody says so. */
export function GoneCard({
  onNobody,
  onSome,
  people,
}: {
  onNobody: () => void;
  onSome: () => void;
  people: readonly Gone[];
}) {
  const t = useExtracted();
  const toNames = useNames();

  return (
    <SettleCard
      line={toNames(people.map(({ name }) => name))}
      picture={<FaceStack people={[...people]} />}
      title={t({
        description:
          "A question about the people a company has who aren't on its new list, to say who left.",
        message:
          "{count, plural, one {# person isn’t on this list. Did they leave?} other {# people aren’t on this list. Did any leave?}}",
        values: { count: people.length },
      })}
    >
      <Button onClick={onNobody} size="lg" variant="outline">
        {t({
          description:
            "A button. Nobody missing on a new list left the company, so they all stay there.",
          message: "Still here",
        })}
      </Button>
      <Button onClick={onSome} size="lg">
        {people.length === 1
          ? t({
              description: "Somebody missing on a new list stopped working there.",
              message: "Left",
            })
          : t({
              description:
                "A button. Opens the people missing on a new list, to mark each who left the company.",
              message: "Say who left",
            })}
      </Button>
    </SettleCard>
  );
}
