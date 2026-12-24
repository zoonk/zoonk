"use client";

import { showCode } from "@zoonk/core/schools/keys/key-code";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { MonitorIcon, SmartphoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type Answer = { data?: { code: string }; status: string };

function BoardAddress({ code, hasFailed }: { code: string | null; hasFailed: boolean }) {
  const t = useExtracted();

  return (
    <div className="bg-muted/60 flex flex-col items-center gap-2 rounded-2xl px-4 py-8 text-center">
      <span className="text-muted-foreground text-base" dir="ltr">
        {`${globalThis.location.host}/board`}
      </span>
      {code && (
        <span
          className="text-4xl font-semibold tracking-wider tabular-nums"
          data-slot="board-code"
          dir="ltr"
        >
          {showCode(code)}
        </span>
      )}
      {!code && !hasFailed && <Skeleton className="h-10 w-44" />}
      {hasFailed && (
        <span className="text-base" role="alert">
          {t("The big screen needs the internet. Your questions don’t.")}
        </span>
      )}
    </div>
  );
}

/** Puts the questions on the room's screen: another computer follows by this code, or this screen is the board. */
export function OpenBoard({
  classSubjectId,
  code,
  onCode,
  onHere,
}: {
  classSubjectId: string;
  code: string | null;
  onCode: (code: string) => void;
  /** Null before there's a question to show. */
  onHere: (() => void) | null;
}) {
  const t = useExtracted();
  const [isOpen, setIsOpen] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);

  const open = async () => {
    setIsOpen(true);
    setHasFailed(false);

    if (!code) {
      const answer = await postToApp<Answer>({
        body: { change: "openBoard", input: { classSubjectId } },
        path: "/api/room",
      });

      if (answer?.data) {
        onCode(answer.data.code);
      } else {
        setHasFailed(true);
      }
    }
  };

  return (
    <>
      <Button
        aria-label={t("Show on a big screen")}
        aria-pressed={code !== null}
        onClick={() => void open()}
        size="icon-bar"
        variant={code ? "secondary" : "ghost"}
      >
        <MonitorIcon aria-hidden="true" />
      </Button>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{t("Show on a big screen")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-6 pb-2">
            <BoardAddress code={code} hasFailed={hasFailed} />
            {onHere && (
              <Button
                onClick={() => {
                  setIsOpen(false);
                  onHere();
                }}
                size="lg"
                variant="outline"
              >
                <SmartphoneIcon aria-hidden="true" data-icon="inline-start" />
                {t("Use this screen")}
              </Button>
            )}
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
