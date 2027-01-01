"use client";

import { FacePicker } from "@/components/look/face-picker";
import { MyFace } from "@/components/look/my-face";
import { getFaceAddress, toFacePerson } from "@/components/look/to-face-person";
import { DRAWN_FACES, type DrawnFace } from "@zoonk/core/teams/people/person-look-contract";
import { FaceWall, FaceWallPerson } from "@zoonk/learn/_components/face-wall";
import { type FacePerson, FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import { useState } from "react";
import { ADDRESS } from "./team-day";
import { LookSection } from "./team-look-section";

const NAMES =
  "Carla Nunes, Daniel Cho, Elena Petrova, Ivy Stone, Marcus Lane, Maya Torres, Noah Fischer, Ruth Adler, Leo Martins, Nina Park, Aisha Bello, Grace Okafor, Victor Hale, Maximiliane Schwarzenberger-Hohenstein".split(
    ", ",
  );

const MANY = 60;
const FEW = 3;
/** One in three picked a face. */
const PICKED_EVERY = 3;

const PEOPLE: readonly FacePerson[] = Array.from({ length: MANY }, (_, index) =>
  toFacePerson({
    id: `person-${index}`,
    look: {
      drawnFace:
        index % PICKED_EVERY === 0
          ? (DRAWN_FACES[(index / PICKED_EVERY) % DRAWN_FACES.length] ?? null)
          : null,
      photo: null,
    },
    name: NAMES[index % NAMES.length] ?? "Ana Souza",
  }),
);

const ME = { id: "nina", name: "Nina Park" };

function Wall({ people }: { people: readonly FacePerson[] }) {
  return (
    <FaceWall>
      {people.map((person, index) => (
        <FaceWallPerson
          key={person.id}
          label={person.name.split(" ")[0]}
          open={{ href: "#person" }}
          person={person}
          state={index % 2 === 0 ? undefined : "done"}
        />
      ))}
    </FaceWall>
  );
}

function Picker() {
  const [picked, setPicked] = useState<DrawnFace | null>("fern");

  return (
    <div className="flex flex-col gap-6">
      <PersonFace person={{ ...ME, image: picked && getFaceAddress(picked) }} size={112} />
      <FacePicker onPick={setPicked} person={ME} picked={picked} />
    </div>
  );
}

export function LookPeople() {
  return (
    <>
      <LookSection title="A face to pick">
        <Picker />
        <MyFace
          account={{ image: null }}
          company={{ address: ADDRESS, drawnFace: "juniper", personId: ME.id, personName: ME.name }}
        />
      </LookSection>
      <LookSection title="Three people, and sixty">
        <Wall people={PEOPLE.slice(0, FEW)} />
        <FaceStack count={MANY} people={PEOPLE} size={40} />
        <Wall people={PEOPLE} />
      </LookSection>
    </>
  );
}
