"use client";

import {
  Cover,
  CoverActions,
  CoverArt,
  CoverBody,
  CoverLine,
  CoverShelf,
  type CoverSubject,
  CoverTitle,
} from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { CoverProgress } from "@zoonk/learn/_components/cover-progress";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { Road } from "@zoonk/learn/_components/road";
import { StageLesson, StageLessons } from "@zoonk/learn/_components/stage-lessons";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Button } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { ADAPTERS, BUDDY } from "../../design/moments/celebration-specimens";
import { getStages, picture } from "./learn-fixtures";
import { JOINERS, PEOPLE } from "./people-fixtures";

type Lesson = { done?: boolean; picture: ReturnType<typeof picture> | null; title: string };

type Shot = {
  action: string;
  line: string;
  second?: string;
  share?: number;
  subject: CoverSubject;
  title: string;
};

const LESSON: Shot = {
  action: "Start",
  line: "Why a white plate turns orange under a lamp, and how to fix it.",
  subject: { kind: "lesson", picture: picture("camera") },
  title: "Custom white balance",
};

const COMPANY = "#1f6b52";

const SHOTS: Readonly<Record<string, Shot>> = {
  call: {
    action: "Start",
    line: "Giulia wants to meet for a coffee. Agree on a time with her.",
    subject: { kind: "conversation" },
    title: "Call with Giulia",
  },
  class: {
    action: "Open",
    line: "Geography, with Ms. Duarte.",
    subject: {
      drawing: (
        <ProgressRing className="size-32" share={0.8}>
          <span className="text-3xl font-semibold">24</span>
        </ProgressRing>
      ),
      ground: "conversation",
      kind: "drawing",
    },
    title: "7B",
  },
  company: {
    action: "Start",
    line: "By Wednesday",
    share: 0.3,
    subject: { ground: { company: COMPANY }, kind: "sticker", picture: getSticker("receipt") },
    title: "Refunds after 30 days",
  },
  draft: {
    action: "Read it",
    line: "3 lessons",
    subject: {
      ground: { company: COMPANY },
      held: true,
      kind: "sticker",
      picture: getSticker("box"),
    },
    title: "Pack a glass table so it never breaks",
  },
  essay: {
    action: "Start",
    line: "Should phones be allowed in class? Argue your side.",
    second: "Skip",
    subject: { kind: "essay" },
    title: "Essay",
  },
  german: {
    action: "Weiter",
    line: "Warum ein weißer Teller unter der Küchenlampe orange aussieht und wie du das vor der Aufnahme korrigierst.",
    share: 0.6,
    subject: { kind: "lesson", picture: picture("light-bulb") },
    title: "Geschwindigkeitsbegrenzungen und Belichtungszeitverlängerung",
  },
  halfway: { ...LESSON, action: "Continue", share: 0.45 },
  held: {
    ...LESSON,
    action: "Subscribe",
    line: "You’ve used your free lessons. More on January 12.",
    subject: { held: true, kind: "lesson", picture: picture("camera") },
  },
  lesson: LESSON,
  "lesson-plain": { ...LESSON, subject: { kind: "lesson", picture: null } },
  mock: {
    action: "Start",
    line: "5 h 30 · 90 questions",
    second: "Skip",
    subject: { kind: "mock" },
    title: "Mock exam",
  },
  over: {
    action: "Keep studying",
    line: "Add your result, or keep going from where you are.",
    second: "Add result",
    subject: { kind: "goalEnd" },
    title: "Your exam is over",
  },
  person: {
    action: "Write it in Spanish",
    line: "She reads Spanish.",
    subject: {
      drawing: <CoverFaces people={PEOPLE.slice(0, 1)} />,
      ground: "attention",
      kind: "drawing",
    },
    title: "Carla can’t read your policy",
  },
  portuguese: {
    action: "Continuar estudando",
    line: "Adicione seu resultado ou continue de onde você parou, sem perder nada do que já aprendeu.",
    second: "Adicionar resultado",
    subject: { kind: "goalEnd" },
    title: "Reconhecimento de responsabilidades socioambientais",
  },
  required: {
    action: "Start",
    line: "By January 7",
    subject: { ground: "neutral", kind: "sticker", picture: getSticker("balance scale") },
    title: "Sexual harassment at work",
  },
  review: {
    action: "Start",
    line: "10 questions on what you’ve learned.",
    second: "Skip",
    subject: { kind: "review" },
    title: "Review",
  },
  test: {
    action: "Start",
    line: "Skip what you already know.",
    second: "Skip",
    subject: { kind: "test" },
    title: "Test",
  },
  "three-people": {
    action: "Let all in",
    line: "hugo@finchhome.com and two more",
    second: "One by one",
    subject: {
      drawing: <CoverFaces people={PEOPLE.slice(2).slice(0, 3)} />,
      ground: { company: COMPANY },
      kind: "drawing",
    },
    title: "Hugo, Ivy and Marcus want to join",
  },
  trickster: {
    action: "Fight",
    line: "“Think you know it? Show me.”",
    subject: { kind: "challenge" },
    title: "The Trickster",
  },
  "two-people": {
    action: "Let both in",
    line: "tessa@finchhome.com and bruno@finchhome.com",
    second: "One by one",
    subject: {
      drawing: <CoverFaces people={JOINERS} />,
      ground: { company: COMPANY },
      kind: "drawing",
    },
    title: "Tessa and Bruno want to join",
  },
};

const ENGLISH: readonly Lesson[] = [
  { picture: picture("window"), title: "Mixed light sources" },
  { picture: picture("paint-palette"), title: "Color relationships in composition" },
  { done: true, picture: picture("light-bulb"), title: "White balance settings" },
];

const LONG: readonly Lesson[] = [
  { picture: null, title: "Beleuchtungsstärkemessgeräte und Farbtemperaturunterschiede" },
  { picture: picture("eye"), title: "Interdisciplinaridade e responsabilidade na fotografia" },
  { done: true, picture: picture("clock"), title: "Belichtungszeit" },
];

function Shown({ shot }: { shot: Shot }) {
  return (
    <Cover>
      <CoverArt subject={shot.subject}>
        {shot.share !== undefined && <CoverProgress share={shot.share} />}
      </CoverArt>
      <CoverBody>
        <CoverTitle>{shot.title}</CoverTitle>
        <CoverLine>{shot.line}</CoverLine>
        <CoverActions>
          {shot.second && (
            <Button size="lg" variant="outline">
              {shot.second}
            </Button>
          )}
          <EnterButton size="lg">{shot.action}</EnterButton>
        </CoverActions>
      </CoverBody>
    </Cover>
  );
}

/** Long words break where their own language breaks them. */
const LANGUAGES: Readonly<Record<string, string>> = { german: "de", portuguese: "pt-BR" };

const FULL = { at: 11, total: 28 };

/** The cover where it stands: under the road, over its stage's other lessons. */
export function CoverSpecimen({ state }: { state: string }) {
  const shot = SHOTS[state] ?? LESSON;
  const lessons = state === "german" || state === "portuguese" ? LONG : ENGLISH;

  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className={cn("flex flex-col px-(--page-gutter) pt-6 pb-10", FRAME_GUTTER_CLASS)}>
        <Road
          buddy={BUDDY}
          className="-mx-(--page-gutter) w-auto"
          hrefFor={() => "#road"}
          stages={getStages(FULL)}
          total={FULL.total}
        />
        <CoverShelf className="mt-6" lang={LANGUAGES[state]}>
          <Shown shot={shot} />
          <StageLessons count={lessons.length}>
            {lessons.map((lesson) => (
              <StageLesson open={{ href: "#lesson" }} key={lesson.title} {...lesson} />
            ))}
          </StageLessons>
        </CoverShelf>
      </div>
    </LearnProvider>
  );
}
