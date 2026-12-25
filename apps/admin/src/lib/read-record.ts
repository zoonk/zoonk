import "server-only";
import { isUuid } from "@zoonk/utils/uuid";
import { notFound } from "next/navigation";

export async function readRecord<T>({
  id,
  load,
}: {
  id: string;
  load: (id: string) => Promise<T | null>;
}): Promise<T> {
  if (!isUuid(id)) {
    notFound();
  }

  const record = await load(id);

  if (!record) {
    notFound();
  }

  return record;
}
