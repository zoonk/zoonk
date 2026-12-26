import { OtherPhone } from "@/components/practice/other-phone";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { Together } from "@/components/try/together";
import { getThisOrigin } from "@/lib/this-origin";
import { getTogetherPath, getTriedPath, readNeed } from "@/lib/try-paths";
import { getReadyRoles } from "@zoonk/core/teams/try/practice-with-visitor";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { QrCode } from "@zoonk/ui/components/qr-code";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/start/together/[ready]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "[noun] The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Conversation({ params, searchParams }: Props) {
  const [{ ready: readyId }, query, locale] = await Promise.all([
    params,
    searchParams,
    getAppLocale(),
  ]);

  const { invite, side } = query;
  const need = readNeed(query);
  const roles = getReadyRoles({ locale, readyId });

  if (!roles) {
    notFound();
  }

  const picked = side === "play" || side === "answer" ? side : null;

  if (picked && invite !== undefined) {
    const [t, origin] = await Promise.all([getExtracted(), getThisOrigin()]);
    const url = `${origin}${getTogetherPath(readyId, "", picked === "play" ? "answer" : "play")}`;

    return (
      <OtherPhone
        exitHref={getTriedPath(need)}
        qr={
          <QrCode
            className="size-56 rounded-2xl bg-white p-2"
            label={t("The code for the other phone")}
            url={url}
          />
        }
        startHref={getTogetherPath(readyId, need, picked)}
        title={roles.answers.title}
        url={url}
      />
    );
  }

  return <Together need={need} readyId={readyId} roles={roles} side={picked} />;
}

export default function TogetherPage(props: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Conversation {...props} />
    </Suspense>
  );
}
