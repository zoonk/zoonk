import { type BlueprintReading } from "@zoonk/core/library/exams/extract-blueprint";
import { readDomainShares } from "@zoonk/core/library/exams/read-domain-shares";

export async function readDomainSharesStep({
  reading,
  ...input
}: Omit<Parameters<typeof readDomainShares>[0], "content"> & {
  reading: BlueprintReading;
}): Promise<BlueprintReading> {
  "use step";
  const content = await readDomainShares({ ...input, content: reading.content });
  return { ...reading, content };
}
