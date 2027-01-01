import { useExtracted } from "next-intl";
import { READY_LOOKS } from "../look/face/ready-looks";

/** The customer a visitor meets on several pages, always the same one. */
export const DIANE = {
  look: READY_LOOKS["sofa-arrived-torn"],
  person: { age: 58, gender: "woman", name: "Diane Foster" },
} as const;

export function useTornSofa(): string {
  const t = useExtracted("practicePeople");
  return t("Your driver just left me a sofa with a ripped corner.");
}
