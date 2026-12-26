"use client";

import { useChange } from "@/components/use-change";
import { getCompanyPath } from "@/lib/company-paths";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { MessageCircleReplyIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { seeAnswerAction } from "./today-actions";

type Answer = {
  asked: string | null;
  from: string | null;
  id: string;
  kind: "note" | "practice";
  words: string;
};

export function AnswerRow({ answer, company }: { answer: Answer; company: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const { asked, from, id, kind, words } = answer;

  const title = from
    ? t({
        description: "A row, and the title of what it opens. {name} is a person who answered.",
        message: "{name} answered you",
        values: { name: from },
      })
    : t({
        description: "A row, and the title of what it opens: the company answered a question.",
        message: "You have an answer",
      });

  const row = (
    <>
      <ListRowIcon>
        <MessageCircleReplyIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        <ListRowDescription className="line-clamp-1">{words}</ListRowDescription>
      </ListRowContent>
    </>
  );

  // What a lead said back is beside the line it's about, on the practice they showed.
  if (kind === "practice") {
    return <ListRowLink href={getCompanyPath(company, `/practice/shown/${id}`)}>{row}</ListRowLink>;
  }

  return (
    <>
      <ListRowButton onClick={() => setIsOpen(true)}>{row}</ListRowButton>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <SheetHeader>
            <DrawerTitle>{title}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-3 pt-2">
            {asked && (
              <p className="text-muted-foreground text-sm wrap-anywhere whitespace-pre-line">
                {asked}
              </p>
            )}
            <p className="wrap-anywhere whitespace-pre-line">{words}</p>
          </DrawerContent>
          <DrawerFooter>
            <EnterButton
              busy={pending}
              onClick={() =>
                change(() => seeAnswerAction({ company, id, kind }), {
                  onReady: () => setIsOpen(false),
                })
              }
              size="lg"
            >
              {t({ description: "A button. They read an answer.", message: "Got it" })}
            </EnterButton>
          </DrawerFooter>
        </DrawerPopup>
      </Drawer>
    </>
  );
}
