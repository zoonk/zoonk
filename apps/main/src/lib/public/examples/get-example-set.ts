import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { lang } from "next/root-params";
import { type ExampleSet } from "./example-set";
import { getLocaleExampleSet } from "./locale-example-sets";

export async function getExampleSet(): Promise<ExampleSet> {
  return getLocaleExampleSet(getSupportedLocaleFromLanguage(await lang()));
}
