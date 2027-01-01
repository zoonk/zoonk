"use client";

import { PracticeFace } from "@/components/look/practice-face";
import { type PracticeMood, type PracticePerson } from "@zoonk/core/practice/practice-person";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { getFirstName } from "@zoonk/utils/first-name";
import { useState } from "react";
import { useMoodWords } from "./practice-words";

/** Whoever they're talking to, whose face follows the talk. A change is read aloud once, in words. */
export function MoodFace({
  isTalking,
  mood,
  person,
  size,
}: {
  isTalking?: boolean;
  mood: PracticeMood;
  person: PracticePerson;
  size: number | string;
}) {
  const say = useMoodWords();
  const first = useFirstValue(mood);
  const [isChanged, setIsChanged] = useState(false);

  // What they look like as it opens is no news, and coming back to it later is.
  if (mood !== first && !isChanged) {
    setIsChanged(true);
  }

  return (
    <>
      <PracticeFace isTalking={isTalking} mood={mood} person={person} size={size} />
      <span aria-live="polite" className="sr-only" role="status">
        {isChanged && say(getFirstName(person.name), mood)}
      </span>
    </>
  );
}
