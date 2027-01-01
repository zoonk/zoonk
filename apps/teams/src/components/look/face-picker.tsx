"use client";

import {
  DRAWN_FACES,
  type DrawnFace,
  toDrawnFace,
} from "@zoonk/core/teams/people/person-look-contract";
import { type FacePerson, PersonFace } from "@zoonk/learn/_components/person-face";
import { RadioInput } from "@zoonk/ui/components/radio-input";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { getFaceAddress } from "./to-face-person";

/** All of them on one line of a door's page. */
const SIZE = 56;

function Choice({
  image,
  isPicked,
  label,
  name,
  onPick,
  person,
  value,
}: {
  image: string | null | undefined;
  isPicked: boolean;
  label: string;
  name: string;
  onPick: (face: DrawnFace | null) => void;
  person: FacePerson;
  value: DrawnFace | "";
}) {
  const id = useId();

  return (
    <label
      className="has-focus-visible:ring-ring/50 press relative flex cursor-pointer rounded-full has-focus-visible:ring-[3px]"
      htmlFor={id}
    >
      <RadioInput
        aria-label={label}
        checked={isPicked}
        className="absolute inset-0 size-full cursor-pointer opacity-0"
        id={id}
        name={name}
        onChange={() => onPick(toDrawnFace(value))}
        value={value}
      />
      <PersonFace
        className="pointer-events-none"
        isNamed
        isPicked={isPicked}
        person={{ ...person, image }}
        size={SIZE}
      />
    </label>
  );
}

/**
 * How somebody looks to their team: the photo of their account (or their initials), or a face drawn for
 * them.
 */
export function FacePicker({
  className,
  name,
  onPick,
  person,
  picked,
}: {
  className?: string;
  /** For a form, which sends it empty for the photo. */
  name?: string;
  onPick: (face: DrawnFace | null) => void;
  /** Them, with their account's photo when it has one. */
  person: FacePerson;
  picked: DrawnFace | null;
}) {
  const t = useExtracted();
  const ownName = useId();
  const group = name ?? ownName;

  return (
    <div
      aria-label={t({
        description:
          "Names a set of small pictures for a screen reader. Somebody picks which one their team sees beside their name.",
        message: "Your picture",
      })}
      className={cn("flex flex-wrap gap-4", className)}
      data-slot="face-picker"
      role="radiogroup"
    >
      <Choice
        image={person.image}
        isPicked={picked === null}
        label={person.image ? t("Your photo") : t("Your initials")}
        name={group}
        onPick={onPick}
        person={person}
        value=""
      />
      {DRAWN_FACES.map((face, index) => (
        <Choice
          image={getFaceAddress(face)}
          isPicked={picked === face}
          key={face}
          label={t({
            description: "Names one of a few drawn faces for a screen reader, by its place.",
            message: "Drawn face {number, number}",
            values: { number: index + 1 },
          })}
          name={group}
          onPick={onPick}
          person={person}
          value={face}
        />
      ))}
    </div>
  );
}
