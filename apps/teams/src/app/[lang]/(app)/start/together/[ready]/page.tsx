import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Together } from "@/components/try/together";
import { getReadyRoles } from "@zoonk/core/teams/try/practice-with-visitor";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start/together/[ready]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Conversation({ params, searchParams }: Props) {
  const [{ ready: readyId }, { side }, locale] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
  ]);

  const roles = getReadyRoles({ locale, readyId });

  if (!roles) {
    notFound();
  }

  return (
    <Together
      readyId={readyId}
      roles={roles}
      side={side === "play" || side === "answer" ? side : null}
    />
  );
}

export default function TogetherPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Conversation {...props} />
    </Suspense>
  );
}
