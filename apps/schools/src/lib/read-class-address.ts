import "server-only";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { notFound } from "next/navigation";
import { readId } from "./read-query";

type Query = Record<string, string | string[] | undefined>;

/** What the address of a class's page says: which class, the rest of it, and the reader's language. */
export async function readClassAddress({
  params,
  searchParams,
}: {
  params: Promise<{ classId: string }>;
  searchParams: Promise<Query>;
}) {
  const [{ classId }, query, language] = await Promise.all([params, searchParams, getAppLocale()]);
  return { classId: readId(classId) ?? notFound(), language, query };
}
