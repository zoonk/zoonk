"use client";

import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { TaskStopMessage } from "@zoonk/learn/_components/task-layout";
import { Link } from "@zoonk/learner-web/i18n/navigation";
import { MENU_URLS } from "@zoonk/learner-web/lib/menu-urls";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { BellOffIcon, MailCheckIcon, MailXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { turnOffStudyReminderEmailAction } from "./actions";

type Result = Awaited<ReturnType<typeof turnOffStudyReminderEmailAction>>;

/** The page's one message, at the top of its column; its action is the bottom bar's. */
function Message({
  description,
  icon,
  title,
}: {
  description?: string;
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <div className="flex flex-1 flex-col gap-6">
      <TaskStopMessage description={description} heading="h1" icon={icon} title={title} />
    </div>
  );
}

function UnsubscribeResult({ result }: { result: Result }) {
  const t = useExtracted("unsubscribe");
  const off = result === "off";

  return (
    <>
      <Message
        description={off ? undefined : t("Nothing was changed.")}
        icon={off ? <MailCheckIcon aria-hidden="true" /> : <MailXIcon aria-hidden="true" />}
        title={off ? t("Email reminders are off") : t("This link is no longer active")}
      />

      <BottomBar>
        <BottomBarActions>
          <EnterLink href={MENU_URLS.reminders} link={Link}>
            {t("Manage reminders")}
          </EnterLink>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

/** Opening the link changes nothing: mail scanners open links too, so only the button turns email off. */
export function UnsubscribeForm({ token }: { token: string | null }) {
  const t = useExtracted("unsubscribe");
  const [result, setResult] = useState<Result | null>(token ? null : "invalid");
  const [isPending, startTransition] = useTransition();

  const turnOff = () =>
    startTransition(async () => {
      const { data } = await safeAsync(() =>
        untilNavigation(turnOffStudyReminderEmailAction(token)),
      );

      if (data === LEFT) {
        return;
      }

      setResult(data);

      if (!data) {
        showErrorToast(t("That didn’t save. Try again."));
      }
    });

  if (result) {
    return <UnsubscribeResult result={result} />;
  }

  return (
    <>
      <Message
        description={t("They can be turned back on in Settings.")}
        icon={<BellOffIcon aria-hidden="true" />}
        title={t("Turn off email reminders")}
      />

      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={isPending} onClick={turnOff}>
            {t("Turn off")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
