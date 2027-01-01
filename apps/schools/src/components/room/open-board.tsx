"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { MonitorIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { TheirScreen } from "./their-screen";

type Answer = { data?: { code: string }; status: string };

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
        edge={code ? undefined : "end"}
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
            {hasFailed ? (
              <p className="py-8 text-center text-base text-balance" role="alert">
                {t("The big screen needs the internet. Your questions don’t.")}
              </p>
            ) : (
              // Only a browser knows its address, and the server draws this page too.
              isOpen && <TheirScreen address={`${globalThis.location.host}/board`} code={code} />
            )}
            {onHere && (
              <Button
                onClick={() => {
                  setIsOpen(false);
                  onHere();
                }}
                size="xl"
                variant="outline"
              >
                {t("Use this screen")}
              </Button>
            )}
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
