import { getMyName } from "@zoonk/core/schools/schools/my-name";
import { Suspense } from "react";
import { isAdult } from "../student-app/student-ages";
import { RaisedHand } from "./raised-hand";

async function Hand() {
  const me = await getMyName();
  return me?.isStudent ? <RaisedHand isForAdult={isAdult(me.age)} /> : null;
}

/** On a page in the frame, for a student alone. */
export function OwnHand() {
  return (
    <Suspense fallback={null}>
      <Hand />
    </Suspense>
  );
}
