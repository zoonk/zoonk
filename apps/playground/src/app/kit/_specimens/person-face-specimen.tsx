"use client";

import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import {
  type FacePerson,
  FaceStack,
  type FaceState,
  PersonFace,
} from "@zoonk/learn/_components/person-face";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { useState } from "react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { PEOPLE } from "./people-fixtures";
import { SectionLabel, SpecimenPage } from "./specimen-page";

const SIZE = { huge: 148, large: 76, medium: 52, small: 38, tiny: 20, wee: 26 };
const SIZES = [SIZE.tiny, SIZE.wee, SIZE.small, SIZE.medium, SIZE.large, SIZE.huge];
const [CARLA, DANIEL, HUGO] = PEOPLE;
const SHOWN = [CARLA, DANIEL].flatMap((person) => person ?? []);
const GROUNDS = 8;
const TEAM = 12;
const SHARE = 0.35;
const NEARLY = 0.8;
const UNDER_WAY_EVERY = 5;
const FEW = PEOPLE.slice(0, 3);

const STATES: readonly {
  label: string;
  props: Partial<React.ComponentProps<typeof PersonFace>>;
}[] = [
  { label: "Not yet", props: {} },
  { label: "Under way", props: { state: "underWay" } },
  { label: "Done", props: { state: "done" } },
  { label: "A share", props: { share: SHARE } },
  { label: "Nothing yet", props: { share: 0 } },
  { label: "Something came", props: { dot: "wrote to you" } },
  { label: "Picked", props: { isPicked: true } },
];

function getState(index: number): FaceState | undefined {
  if (index % 3 === 1) {
    return "done";
  }

  return index % UNDER_WAY_EVERY === 0 ? "underWay" : undefined;
}

function firstName({ name }: FacePerson): string {
  return name.split(" ").at(0) ?? name;
}

function Wall({ people }: { people: readonly FacePerson[] }) {
  return (
    <FaceWall>
      {people.map((person, index) => (
        <FaceWallPerson
          detail={getState(index) === "done" ? "Oct 3" : "Mon"}
          key={person.id}
          label={firstName(person)}
          open={{ href: "#person" }}
          person={person}
          state={getState(index)}
        />
      ))}
    </FaceWall>
  );
}

function Picking() {
  const [picked, setPicked] = useState<readonly (number | string)[]>(["person-0", "person-1"]);

  function toggle(id: number | string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]));
  }

  return (
    <FaceWall size={SIZE.small}>
      {PEOPLE.slice(0, TEAM * 2).map((person) => (
        <FaceWallPerson
          isPicked={picked.includes(person.id)}
          key={person.id}
          label={firstName(person)}
          open={{ onClick: () => toggle(person.id) }}
          person={person}
        />
      ))}
    </FaceWall>
  );
}

function Sizes({ state }: { state?: FaceState }) {
  return SHOWN.map((person) => (
    <div className="flex flex-wrap items-center gap-5" key={person.id}>
      {SIZES.map((size) => (
        <PersonFace key={size} person={person} size={size} state={state} />
      ))}
    </div>
  ));
}

function Stacks() {
  return (
    <>
      <FaceStack people={PEOPLE.slice(0, 2)} size={20} />
      <FaceStack people={PEOPLE.slice(0, TEAM)} />
      <FaceStack most={3} people={PEOPLE.slice(3, TEAM)} />
      <FaceStack count={5000} people={PEOPLE.slice(0, TEAM)} size={48} />
    </>
  );
}

function Specimen({ state }: { state: string }) {
  switch (state) {
    case "grounds":
      return (
        <div className="flex flex-wrap gap-4">
          {Array.from({ length: GROUNDS }, (_, index) => (
            <PersonFace key={index} person={{ id: index, name: "Ana Souza" }} size={64} />
          ))}
        </div>
      );
    case "picking":
      return <Picking />;
    case "stacks":
      return <Stacks />;
    case "states":
      return STATES.map(({ label, props }) => (
        <div className="flex items-center gap-6" key={label}>
          <span className="w-28 text-xs">{label}</span>
          {SHOWN.map((person) => (
            <PersonFace key={person.id} person={person} size={SIZE.medium} {...props} />
          ))}
          {HUGO && <PersonFace person={HUGO} size={SIZE.wee} {...props} />}
        </div>
      ));
    default:
      return (
        <>
          <Sizes />
          <SectionLabel>Under way</SectionLabel>
          <Sizes state="underWay" />
          <SectionLabel>Done</SectionLabel>
          <Sizes state="done" />
          <SectionLabel>A share</SectionLabel>
          <div className="flex flex-wrap items-center gap-5">
            {SIZES.map((size) => (
              <PersonFace
                key={size}
                person={{ id: size, name: "Ana Souza" }}
                share={NEARLY}
                size={size}
              />
            ))}
          </div>
        </>
      );
  }
}

export function PersonFaceSpecimen({ state }: { state: string }) {
  if (state === "wall" || state === "three") {
    return (
      <LearnProvider adapters={ADAPTERS}>
        <div className={cn("px-(--page-gutter) py-6", FRAME_GUTTER_CLASS)}>
          <Wall people={state === "wall" ? PEOPLE : FEW} />
        </div>
      </LearnProvider>
    );
  }

  return (
    <SpecimenPage>
      <Specimen state={state} />
    </SpecimenPage>
  );
}
