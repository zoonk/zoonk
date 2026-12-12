import { type BlueprintReading } from "@zoonk/core/library/exams/extract-blueprint";
import { readDomainShares } from "@zoonk/core/library/exams/read-domain-shares";

export async function readDomainSharesStep({
  reading,
  ...input
}: Omit<Parameters<typeof readDomainShares>[0], "content"> & { reading: BlueprintReading }) {
  "use step";
  const { content, unkept } = await readDomainShares({ ...input, content: reading.content });
  return { reading: { ...reading, content }, unkept };
}
