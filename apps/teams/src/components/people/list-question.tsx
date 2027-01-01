"use client";

import { useState } from "react";
import {
  EmailCard,
  GoneCard,
  type PeopleList,
  SamePersonCard,
  SameTeamCard,
} from "./list-questions";
import { type useListChoices } from "./use-list-choices";
import { WhoIsGone } from "./who-is-gone";

type Choices = ReturnType<typeof useListChoices>;

/** What of a list only a person can say, one thing at a time. */
export function useListQuestion({
  choices,
  company,
  list: { id: listId, missing, needEmail, teamDoubts },
  onSaved,
}: {
  choices: Choices;
  company: string;
  list: PeopleList;
  /** Where no page reads the list again by itself. */
  onSaved?: () => void;
}): React.ReactNode {
  const [leftOut, setLeftOut] = useState<ReadonlySet<number>>(new Set());
  const [isGoneSaid, setIsGoneSaid] = useState(false);
  const [isMarking, setIsMarking] = useState(false);

  const doubt = teamDoubts.find(({ id }) => choices.input.answers[id] === undefined);
  const noEmail = needEmail.filter(({ row }) => !leftOut.has(row));
  const [person] = noEmail;

  const sayGone = (ids: readonly string[]) => {
    choices.sayLeft(ids);
    setIsGoneSaid(true);
    setIsMarking(false);
  };

  if (doubt) {
    return (
      <SameTeamCard
        doubt={doubt}
        key={doubt.id}
        onAnswer={(isSame) => choices.answer(doubt.id, isSame)}
      />
    );
  }

  const { namesake } = choices;

  if (namesake) {
    return (
      <SamePersonCard
        key={namesake.id}
        namesake={namesake}
        onAnswer={(isSame) => choices.answer(namesake.id, isSame)}
      />
    );
  }

  if (person) {
    return (
      <EmailCard
        company={company}
        // One saved with another slip in it is asked again, with what's wrong now.
        key={`${person.row}:${person.written}`}
        listId={listId}
        more={noEmail.length - 1}
        onLeaveAll={() => setLeftOut(new Set(needEmail.map(({ row }) => row)))}
        onLeaveOut={() => setLeftOut(new Set([...leftOut, person.row]))}
        onSaved={onSaved}
        person={person}
      />
    );
  }

  return missing.length > 0 && !isGoneSaid ? (
    <>
      <GoneCard
        onNobody={() => sayGone([])}
        onSome={() =>
          missing.length === 1 ? sayGone(missing.map(({ id }) => id)) : setIsMarking(true)
        }
        people={missing}
      />
      {isMarking && (
        <WhoIsGone onClose={() => setIsMarking(false)} onSave={sayGone} people={missing} />
      )}
    </>
  ) : null;
}
