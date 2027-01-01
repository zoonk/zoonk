"use client";

import { LIST_FILES, useSendFile } from "@/components/steps/list-files";
import { useChange } from "@/components/use-change";
import { readListAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { useExtracted } from "next-intl";
import { useState } from "react";

/** Reads a list of people, however it came, and opens what we found on it. */
export function useSendList(company: string) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const send = (form: FormData) =>
    change(() => readListAction(company, form), {
      onReady: ({ id: listId }) => router.push(getCompanyPath(company, `/people/add/${listId}`)),
      refusals: {
        nobodyFound: t(
          "We couldn’t find anybody there. Try a list with a name and an email on each line.",
        ),
        notOpened: t(
          "We couldn’t open that file. Save it again as an Excel file, or paste your list.",
        ),
        tooBig: t("That file is over 4 MB. Leave only the list of people in it."),
        tooLong: t({
          description:
            "Somebody sent a list we'd only read in part, so we read none of it. A line is a person, and columns are what stands beside each one.",
          message:
            "That’s over 6,000 lines or 400 columns. Leave only the list in it, or split it into smaller files.",
        }),
      },
    });

  const sendText = (text: string) => {
    const form = new FormData();
    form.set("text", text);
    send(form);
  };

  return { isReading: pending, sendFile: useSendFile(send), sendText };
}

/** Where a list is pasted, or its file picked. */
export function ListSheet({
  isReading,
  onClose,
  placeholder,
  sendFile,
  sendText,
}: ReturnType<typeof useSendList> & {
  onClose: () => void;
  /** An example of its lines. Left out, they're people to bring. */
  placeholder?: string;
}) {
  const t = useExtracted();
  const [text, setText] = useState("");

  const title = t({
    description: "Title of a sheet to paste a company's list of people into.",
    message: "Paste your list",
  });

  return (
    <Drawer onOpenChange={(open) => !open && !isReading && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{title}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <Textarea
            aria-label={title}
            autoFocus
            className="min-h-40"
            onChange={(event) => setText(event.target.value)}
            placeholder={
              placeholder ??
              t({
                description:
                  "The empty field's example of a list of people, one on each line: a name, an email and a team. Use names and an address people write in this language, and keep the two lines.",
                message: "Nina Park, nina@company.com, Sales\nLeo Martins, leo@company.com",
              })
            }
            value={text}
          />
        </DrawerContent>
        <DrawerFooter>
          <FileButton
            accept={LIST_FILES}
            disabled={isReading}
            onChange={(event) => sendFile(takeFiles(event.target)[0])}
            size="lg"
          >
            {t("Choose a file")}
          </FileButton>
          <Button
            busy={isReading}
            disabled={text.trim() === ""}
            onClick={() => sendText(text)}
            size="lg"
          >
            {t("Continue")}
          </Button>
        </DrawerFooter>
      </DrawerPopup>
    </Drawer>
  );
}
