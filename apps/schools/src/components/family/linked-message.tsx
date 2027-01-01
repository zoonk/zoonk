"use client";

import { getReportPath } from "@/lib/family-paths";
import { askMessage } from "@/lib/message-requests";
import { type stopMessages } from "@zoonk/core/schools/messages/open-message";
import { type SeenMessage } from "@zoonk/core/schools/messages/see-message";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { safeAsync } from "@zoonk/utils/error";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { StepPage } from "../setup/step-page";
import { FamilyCode } from "./family-code";
import { MessageView } from "./message-view";
import { ToFamilyDoor } from "./to-family-door";
import { useMessage } from "./use-message";

function MessageSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <Skeleton className="h-9 w-4/5 rounded-md" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-15 rounded-lg" />
        <Skeleton className="h-15 rounded-lg" />
        <Skeleton className="h-15 rounded-lg" />
      </div>
    </div>
  );
}

/** "Stop" on the very page the message opened, and back again with one tap. */
function StopHere({ link, message }: { link: string; message: SeenMessage }) {
  const t = useExtracted();
  const [isStopped, setIsStopped] = useState(false);
  const [isSaving, startSaving] = useTransition();

  const set = (stops: boolean) =>
    startSaving(async () => {
      const { data: answer } = await safeAsync(() =>
        askMessage<typeof stopMessages>("stopMessages", { link }, { stops }),
      );

      if (answer?.status !== "ready") {
        showErrorToast(t("That didn’t get through. Try again."));
        return;
      }

      setIsStopped(stops);

      if (stops) {
        showSuccessToast(t("Stopped"), { label: t("Undo"), onClick: () => set(false) });
      }
    });

  return (
    <Button
      className="text-muted-foreground h-auto self-start text-start"
      disabled={isStopped || isSaving}
      edge="start"
      onClick={() => set(true)}
      size="lg"
      variant="ghost"
    >
      <span dir={getTextDirection(message.language)} lang={message.language}>
        {message.ours.stop}
      </span>
    </Button>
  );
}

function OpenedLink({ link }: { link: string }) {
  const t = useExtracted();
  const [goingTo, setGoingTo] = useState<"/today" | ReturnType<typeof getReportPath> | null>(null);
  const { opened, read } = useMessage({ link });
  const message = opened.status === "ready" ? opened.message : null;

  // The link did its part. The same code as anything else beyond one message opens the rest.
  if (goingTo || opened.status === "linkEnded") {
    return (
      <FamilyCode
        link={link}
        next={goingTo ?? "/today"}
        onBack={
          message && (
            <Button
              aria-label={t("Back")}
              edge="start"
              onClick={() => setGoingTo(null)}
              size="icon-bar"
              variant="ghost"
            >
              <ChevronLeftIcon aria-hidden="true" className="rtl:-scale-x-100" />
            </Button>
          )
        }
        school={message?.school}
        title={goingTo === "/today" ? undefined : message?.title}
      />
    );
  }

  if (opened.status === "notFound") {
    return (
      <StepPage
        bar={<ToFamilyDoor />}
        picture="message"
        title={t({
          description:
            "A message's link opens nothing: it was taken back, or isn't theirs to read.",
          message: "This message isn’t here anymore",
        })}
      />
    );
  }

  if (opened.status === "failed") {
    return (
      <StepPage
        bar={
          <BottomBar>
            <BottomBarActions>
              <Button onClick={() => void read()} size="xl">
                {t("Try again")}
              </Button>
            </BottomBarActions>
          </BottomBar>
        }
        picture="message"
        title={t("That didn’t work")}
      />
    );
  }

  return (
    <StepPage school={message?.school}>
      {message ? (
        <>
          <MessageView
            address={{ link }}
            message={message}
            onAnswered={read}
            onOpen={() => setGoingTo(message.reportOf ? getReportPath(message.reportOf) : "/today")}
          />
          <div
            className="flex flex-col items-start gap-1 border-t pt-5"
            dir={getTextDirection(message.language)}
          >
            <Button edge="start" onClick={() => setGoingTo("/today")} size="lg" variant="ghost">
              <span dir={getTextDirection(message.language)} lang={message.language}>
                {message.ours.allChildren}
              </span>
            </Button>
            <StopHere link={link} message={message} />
          </div>
        </>
      ) : (
        <MessageSkeleton />
      )}
    </StepPage>
  );
}

/**
 * What a message's address opens. The link comes after the `#`, so no server writes it down and a preview
 * draws nothing of it, and it stays there: this is somebody's own phone, and reloading must work.
 */
export function LinkedMessage() {
  const link = useBrowserValue(
    () => location.hash.slice(1),
    () => null,
  );

  if (link === null) {
    return (
      <StepPage>
        <MessageSkeleton />
      </StepPage>
    );
  }

  return <OpenedLink key={link} link={link} />;
}
