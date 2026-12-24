import "server-only";
import { z } from "zod";
import { defineSchoolTask, toTaskAnswer } from "../phone/define-school-task";
import { askSecondStep, passSecondStep } from "./pass-second-step";
import { sixDigitsSchema } from "./sent-code";

/** Emails the code an operation asks for when it answers that a second step is needed. */
export const sendSecondStepCode = defineSchoolTask({
  input: z.strictObject({}),
  name: "sendSecondStepCode",
  output: z.object({ email: z.string() }),
  run: async () => {
    const asked = await askSecondStep({ byEmail: true });

    return asked.status === "code"
      ? { data: { email: asked.email }, status: "ready" }
      : toTaskAnswer(asked);
  },
});

/** The right code lets this session past the second step for twelve hours. */
export const proveSecondStep = defineSchoolTask({
  input: z.strictObject({ code: sixDigitsSchema }),
  name: "proveSecondStep",
  output: z.object({}),
  run: async (proof) => {
    const passed = await passSecondStep(proof);
    return passed.status === "passed" ? { data: {}, status: "ready" } : toTaskAnswer(passed);
  },
});
