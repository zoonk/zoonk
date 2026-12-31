"use client";

import { CallRing } from "@/components/look/call-ring";
import { FaceDrawing } from "@/components/look/face/face-drawing";
import { type FaceMood } from "@/components/look/face/face-mood";
import { type DrawnPerson } from "@/components/look/face/pick-look";
import { READY_LOOKS } from "@/components/look/face/ready-looks";
import { PracticeCard, PracticeCardAdd, PracticeCards } from "@/components/look/practice-card";
import { PracticeBubble, PracticeFace } from "@/components/look/practice-face";
import { getGround } from "@zoonk/learn/_components/ground";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { Button } from "@zoonk/ui/components/button";
import { useState } from "react";
import { LookSection } from "./team-look-section";

const DIANE: DrawnPerson = { age: 58, gender: "woman", name: "Diane Foster" };
const DIANE_LOOK = READY_LOOKS["sofa-arrived-torn"];
const OPEN = { href: "#practice" };
const MOODS: readonly FaceMood[] = ["gone", "leaving", "angry", "annoyed", "listening", "warm"];
const SIZE = { call: 200, large: 168, mood: 112, small: 40, tiny: 24 };

const AGE = { least: 22, span: 52, step: 17 };

const FORTY =
  "Hannah Vogel, Jürgen Krause, Beatriz Lima, Paul Novak, Ingrid Berg, Ali Demir, Chloe Martin, Tariq Khan, Rosa Aguilar, Nils Andersson, Fatima Diallo, George Pappas, Mei Chen, Lucas Rocha, Irene Costa, Kofi Asante, Elena Petrova, Dan Murphy, Yuki Tanaka, Marco Rossi, Sofia Reyes, Ben Cole, Agnes Weber, Dez Carter, Lena Hoffmann, Walter Boone, Nadia Popescu, Chris Doyle, Marta Silva, Kenji Mori, Ruth Adler, Victor Hale, Layla Aziz, Tom Hill, Priya Nair, Omar Haddad, Jo Becker, Sam Ortega, Alma Ruiz, Igor Petrov"
    .split(", ")
    .map((name, index) => ({
      age: AGE.least + ((index * AGE.step) % AGE.span),
      gender: index % 2 === 0 ? ("woman" as const) : ("man" as const),
      name,
    }));

const WALL: readonly (Omit<React.ComponentProps<typeof PracticeCard>, "open"> & {
  person: DrawnPerson;
})[] = [
  {
    children: <PeopleMeter done={1} total={3} />,
    look: DIANE_LOOK,
    person: DIANE,
    says: "Your driver just left me a sofa with a ripped corner.",
    who: "Diane, a customer",
  },
  {
    look: READY_LOOKS["too-expensive"],
    mood: "warm",
    person: { age: 51, gender: "woman", name: "Helen Brandt" },
    says: "It’s too expensive.",
    who: "Helen, a buyer",
  },
  {
    look: READY_LOOKS["refund-after-45-days"],
    mood: "annoyed",
    person: { age: 34, gender: "man", name: "Tom Rivera" },
    says: "I bought it 45 days ago. I want my money back.",
    who: "Tom, a customer",
  },
  {
    look: READY_LOOKS["no-to-a-raise"],
    person: { age: 36, gender: "man", name: "Omar Haddad" },
    says: "I’d like to talk about my salary.",
    who: "Omar, on your team",
  },
  {
    person: { age: 47, gender: "man", name: "Maximilian Schwarzenberger" },
    says: "Entschuldigung, ich warte seit fünfundvierzig Minuten auf den Kundendienstmitarbeiter und niemand sagt mir etwas.",
    who: "Maximilian, ein Kunde",
  },
];

function Moods() {
  const [mood, setMood] = useState<FaceMood>("annoyed");

  return (
    <div className="flex flex-wrap items-end gap-4">
      <PracticeFace look={DIANE_LOOK} mood={mood} person={DIANE} size={SIZE.large} />
      <span className="flex flex-wrap gap-2">
        {MOODS.map((name) => (
          <Button key={name} onClick={() => setMood(name)} size="sm" variant="outline">
            {name}
          </Button>
        ))}
      </span>
    </div>
  );
}

function Call() {
  const [isSpeaking, setIsSpeaking] = useState(true);

  return (
    <div
      className={`grid justify-items-center gap-14 rounded-xl px-6 py-14 ${getGround("conversation").className ?? ""}`}
    >
      <CallRing isSpeaking={isSpeaking}>
        <PracticeFace look={DIANE_LOOK} mood="warm" person={DIANE} size={SIZE.call} />
      </CallRing>
      <Button onClick={() => setIsSpeaking(!isSpeaking)} size="sm" variant="outline">
        {isSpeaking ? "Stop" : "Speak"}
      </Button>
    </div>
  );
}

export function LookPractice() {
  return (
    <>
      <LookSection title="Practice">
        <PracticeCards>
          {WALL.map((card) => (
            <PracticeCard key={card.person.name} open={OPEN} {...card} />
          ))}
          <PracticeCardAdd note="Only you see it" open={OPEN}>
            Somebody of your own
          </PracticeCardAdd>
        </PracticeCards>
      </LookSection>
      <LookSection title="Moods">
        <div className="flex flex-wrap gap-4">
          {MOODS.map((mood) => (
            <span className="flex flex-col items-center gap-2 text-xs" key={mood}>
              <PracticeFace look={DIANE_LOOK} mood={mood} person={DIANE} size={SIZE.mood} />
              {mood}
            </span>
          ))}
          {MOODS.map((mood) => (
            <PracticeFace
              key={mood}
              look={READY_LOOKS["no-to-a-raise"]}
              mood={mood}
              person={DIANE}
              size={SIZE.mood}
            />
          ))}
        </div>
        <Moods />
      </LookSection>
      <LookSection title="Before it starts, and a call">
        <div
          className={`grid justify-items-center gap-6 rounded-xl px-6 py-10 ${getGround("conversation").className ?? ""}`}
        >
          <PracticeBubble>Your driver just left me a sofa with a ripped corner.</PracticeBubble>
          <PracticeFace look={DIANE_LOOK} mood="annoyed" person={DIANE} size={SIZE.large} />
        </div>
        <Call />
      </LookSection>
      <LookSection title="Forty by their names">
        <div className="flex flex-wrap gap-3">
          {FORTY.map((person) => (
            <PracticeFace key={person.name} person={person} size={72} />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PracticeFace look={DIANE_LOOK} person={DIANE} size={SIZE.small} />
          <PracticeFace look={DIANE_LOOK} person={DIANE} size={SIZE.small} state="done" />
          <PracticeFace look={DIANE_LOOK} person={DIANE} size={SIZE.tiny} />
          <span className="size-20 overflow-hidden rounded-xl">
            <FaceDrawing look={DIANE_LOOK} />
          </span>
        </div>
      </LookSection>
    </>
  );
}
