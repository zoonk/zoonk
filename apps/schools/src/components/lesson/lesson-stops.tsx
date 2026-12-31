import { HandUp } from "@/components/enter/hand-up";
import { isStudentsSchoolGone } from "@zoonk/core/schools/access/reader";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskActions, TaskStopMessage } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { LearnerDocumentLink } from "@zoonk/learner-web/components/learner-document-link";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type AppHref, getLoginPath } from "@zoonk/learner-web/lib/auth/login-href";
import { LockIcon, SearchXIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

function LessonStop({
  action,
  icon,
  title,
}: {
  action: React.ReactNode;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <TaskFrame exitHref="/today" footer={<TaskActions>{action}</TaskActions>}>
      <div className="flex flex-1 flex-col gap-6 pt-4 pb-8">
        <TaskStopMessage heading="h1" icon={icon} title={title} />
      </div>
    </TaskFrame>
  );
}

async function NotFoundStop({ title }: { title: string }) {
  const t = await getExtracted();

  return (
    <LessonStop
      action={<EnterLink href="/today">{t("Today")}</EnterLink>}
      icon={<SearchXIcon aria-hidden="true" />}
      title={title}
    />
  );
}

/** One answer for a lesson that isn't there and one that isn't this student's. */
export async function LessonNotFound() {
  const t = await getExtracted();
  return <NotFoundStop title={t("This lesson isn’t here")} />;
}

/** A page that fills the screen and isn't there, or isn't this person's to open. */
export async function ScreenNotFound() {
  const t = await getExtracted();
  return <NotFoundStop title={t("Page not found")} />;
}

/** `next` is where an adult comes back to. A student's lesson opens again from their own Today. */
export async function LessonSignIn({ next }: { next: AppHref | null }) {
  const [t, locale, isGone] = await Promise.all([
    getExtracted(),
    getAppLocale(),
    isStudentsSchoolGone(),
  ]);

  if (isGone) {
    return (
      <main className="flex min-h-dvh flex-col px-(--page-gutter)">
        <HandUp>{t("Your school isn’t using Zoonk right now. Ask your teacher.")}</HandUp>
      </main>
    );
  }

  return (
    <LessonStop
      action={
        next ? (
          <LearnerDocumentLink href={getLoginPath({ locale, next })}>
            {t("Log in")}
          </LearnerDocumentLink>
        ) : (
          <EnterLink href="/student">{t("Log in")}</EnterLink>
        )
      }
      icon={<LockIcon aria-hidden="true" />}
      title={t("Log in to continue")}
    />
  );
}
