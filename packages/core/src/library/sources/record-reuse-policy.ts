import "server-only";
import { found, prisma } from "@zoonk/db";
import { type ReusePolicy } from "./source-contract";

export async function recordReusePolicy({
  policy,
  sourceId,
}: {
  policy: ReusePolicy;
  sourceId: string;
}): Promise<boolean> {
  const source = await prisma.orm.public.Source.where({ id: sourceId })
    .select("reusePolicy", "url")
    .first();

  if (!source || source.reusePolicy !== null) {
    return false;
  }

  await found(
    prisma.orm.public.Source.where({ id: sourceId }).updateAll({
      reusePolicy: { ...policy, termsUrl: policy.termsUrl ?? source.url },
    }),
  );

  return true;
}
