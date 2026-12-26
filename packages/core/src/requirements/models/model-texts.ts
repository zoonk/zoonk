import { type SupportedLocale } from "@zoonk/utils/locale";

const COMPANY = "{{COMPANY}}";
const CONTACT = "{{CONTACT}}";

/** What a government publishes for a company to copy as its own policy, with its blanks named. */
export type ModelText = { language: SupportedLocale; title: string; url: string; words: string };

const MODELS: Readonly<Record<string, () => Promise<ModelText>>> = {
  "us-harassment-new-york": async () =>
    (await import("./harassment-new-york")).NEW_YORK_HARASSMENT_POLICY,
};

/** `contact` is who hears about it at the company. With nobody picked yet, it's whoever runs it. */
export async function fillModelText(
  cardId: string,
  { company, contact }: { company: string; contact: string | null },
): Promise<ModelText | null> {
  const model = await MODELS[cardId]?.();

  return model
    ? {
        ...model,
        words: model.words
          .replaceAll(COMPANY, company)
          .replaceAll(CONTACT, contact ?? `whoever runs ${company}`),
      }
    : null;
}
