import { findSources } from "@zoonk/core/library/sources/find-sources";

export async function findSourcesStep(input: Parameters<typeof findSources>[0]) {
  "use step";
  return findSources(input);
}
