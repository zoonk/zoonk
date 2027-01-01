import { useExtracted } from "next-intl";

/** The customer a visitor meets on several pages is `ANGRY_CUSTOMER`, and this is what she says first. */
export function useTornSofa(): string {
  const t = useExtracted("practicePeople");
  return t("Your driver just left me a sofa with a ripped corner.");
}
