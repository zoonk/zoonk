"use client";

import { StepBack } from "@/components/setup/step-back";
import { enterWithNumberAction } from "@/lib/student-actions";
import { type SignInClass } from "@zoonk/core/schools/keys/sign-in-student";
import { useState } from "react";
import { AdultHere, useAdultHere } from "./adult-here";
import { AskTeacher } from "./ask-teacher";
import { CardCodeStep } from "./card-code-step";
import { ClassCodeStep } from "./class-code-step";
import { DeviceStep } from "./device-step";
import { type ClassNumber, NumberStep } from "./number-step";
import { PictureStep } from "./picture-step";
import { type EnterProblem, useEnter } from "./use-enter";

/** A student's way in: their class, their number, then their pictures or what's on their card. */
export function StudentSignIn({
  adult: signedIn,
  classes: known,
  hasLeft: isLeft,
}: {
  adult: string | null;
  /** The classes that share this device. None on a device nobody has used. */
  classes: readonly SignInClass[];
  /** Every class that shares this device is of a school that left. */
  hasLeft: boolean;
}) {
  const { adult, onEnded } = useAdultHere(signedIn);
  const [hasLeft, setHasLeft] = useState(isLeft);
  const [found, setFound] = useState<SignInClass | null>(null);
  const [isTypingClass, setIsTypingClass] = useState(known.length === 0);
  const [currentCode, setCurrentCode] = useState(known[0]?.code);
  const [picked, setPicked] = useState<ClassNumber | null>(null);
  /** What was right on a device nobody said whose it is. */
  const [given, setGiven] = useState("");
  const [problem, setProblem] = useState<EnterProblem | null>(null);
  const { enter, isEntering } = useEnter({ onStatus: setProblem });

  const classes = found ? [found, ...known.filter(({ code }) => code !== found.code)] : known;
  const current = classes.find(({ code }) => code === currentCode) ?? classes[0];

  function startOver() {
    setPicked(null);
    setProblem(null);
    setGiven("");
  }

  function send(next: string, isSharedDevice: boolean | null = null) {
    if (current && picked) {
      setGiven(next);

      enter(() =>
        enterWithNumberAction({
          classCode: current.code,
          given: next,
          isSharedDevice,
          number: picked.number,
        }),
      );
    }
  }

  if (adult) {
    return <AdultHere name={adult} onEnded={onEnded} />;
  }

  if (hasLeft) {
    return (
      <AskTeacher
        hasLeft
        onBack={() => {
          setHasLeft(false);
          setIsTypingClass(true);
        }}
      />
    );
  }

  if (isTypingClass || !current) {
    return (
      <ClassCodeStep
        onFound={(next) => {
          setFound(next);
          setCurrentCode(next.code);
          setIsTypingClass(false);
        }}
        onLeft={() => setHasLeft(true)}
        start={classes.length > 0 && <StepBack onBack={() => setIsTypingClass(false)} />}
      />
    );
  }

  if (!picked) {
    return (
      <NumberStep
        classes={classes}
        current={current}
        onAnotherClass={() => setIsTypingClass(true)}
        onClass={setCurrentCode}
        onNumber={setPicked}
      />
    );
  }

  if (problem === "stopped" || problem === "notFound" || problem === "schoolLeft") {
    return <AskTeacher hasLeft={problem === "schoolLeft"} onBack={startOver} />;
  }

  if (problem === "askDevice") {
    return <DeviceStep isEntering={isEntering} onPicked={(isShared) => send(given, isShared)} />;
  }

  const step = {
    isEntering,
    isWrong: problem !== null,
    onBack: startOver,
    onTry: () => setProblem(null),
  };

  return picked.way === "pictures" ? (
    <PictureStep {...step} className={current.name} number={picked.number} onTapped={send} />
  ) : (
    <CardCodeStep {...step} onTyped={send} school={current.school} />
  );
}
