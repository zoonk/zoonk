"use client";

import { CallScreen } from "@/components/practice/call-screen";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { useExtracted } from "next-intl";
import { DemoHost } from "./demo-host";
import { toStillCall } from "./still-call";

const ignore = () => null;

const CALL = { characterSpeaking: true, turns: [] };

export const DIANE: PracticePerson = {
  about: "",
  age: 58,
  face: "sofa-arrived-torn",
  gender: "woman",
  name: "Diane Foster",
  relation: "",
};

export const HELEN: PracticePerson = {
  about: "",
  age: 51,
  face: "too-expensive",
  gender: "woman",
  name: "Helen Marsh",
  relation: "",
};

export function SofaCall() {
  return (
    <DemoHost fullScreen>
      <CallScreen
        call={toStillCall({ ...CALL, elapsedSeconds: 102 })}
        ending={null}
        mood="listening"
        onEnd={ignore}
        onHint={ignore}
        person={DIANE}
        saving={null}
      />
    </DemoHost>
  );
}

export function HotelCall() {
  const t = useExtracted("teamDemo");

  return (
    <DemoHost fullScreen>
      <CallScreen
        call={toStillCall({ ...CALL, elapsedSeconds: 142 })}
        ending={null}
        hint={t("Say your price and wait")}
        mood="annoyed"
        onEnd={ignore}
        onHint={ignore}
        person={HELEN}
        saving={null}
      />
    </DemoHost>
  );
}
