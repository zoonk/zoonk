"use client";

import { addQuestionsAction, importTicketsAction } from "@/lib/dashboard/ticket-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { safeAsync } from "@zoonk/utils/error";
import { UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { MAX_TICKET_BYTES, useTicketFailureWords } from "../dashboard/ticket-import";

/** What customers ask, typed one on each line or as their help desk exports it. */
export function AddQuestions({ onClose }: { onClose: () => void }) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const toWords = useTicketFailureWords();
  const [text, setText] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const [reading, startTransition] = useTransition();

  function send(read: () => ReturnType<typeof importTicketsAction>) {
    setFailure(null);

    startTransition(async () => {
      const { data } = await safeAsync(read);

      if (data?.status !== "imported") {
        setFailure(toWords(data?.status));
      } else if (data.grouped.length === 0) {
        setFailure(
          t({
            description:
              "When what a company typed or sent has no question about using what it sells.",
            message: "We didn’t find a question we could answer. Try a few more.",
          }),
        );
      } else {
        router.refresh();
        onClose();
      }
    });
  }

  return (
    <Drawer onOpenChange={(open) => !open && !reading && onClose()} open>
      <DrawerPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            send(() => addQuestionsAction(text));
          }}
        >
          <SheetHeader>
            <DrawerTitle>{t("What customers ask you")}</DrawerTitle>
          </SheetHeader>
          <DrawerContent className="flex flex-col gap-4 pt-2">
            <Field>
              <FieldLabel htmlFor={id}>{t("One question on each line")}</FieldLabel>
              <Textarea
                className="min-h-32"
                id={id}
                onChange={(event) => setText(event.target.value)}
                placeholder={t({
                  description:
                    "Two example questions, one on each line, in the box where a company types what its customers ask.",
                  message: "Can I freeze it?\nHow long does it keep?",
                })}
                readOnly={reading}
                value={text}
              />
            </Field>
            {failure && <ChangeSaveError expected>{failure}</ChangeSaveError>}
          </DrawerContent>
          <DrawerFooter>
            <FileButton
              accept=".csv,text/csv"
              disabled={reading}
              onChange={(event) => {
                const [file] = event.target.files ?? [];
                event.target.value = "";

                if (!file) {
                  return;
                }

                if (file.size > MAX_TICKET_BYTES) {
                  setFailure(t("That file is over 4 MB. Export one month at a time."));
                  return;
                }

                send(async () => importTicketsAction(await file.text()));
              }}
              size="lg"
            >
              <UploadIcon aria-hidden="true" data-icon="inline-start" />
              {t({
                description:
                  "Opens a file: the support questions a company's help desk exports as a CSV.",
                message: "Support tickets (CSV)",
              })}
            </FileButton>
            <EnterButton busy={reading} disabled={!text.trim()} size="lg" type="submit">
              {t("Add")}
            </EnterButton>
          </DrawerFooter>
        </form>
      </DrawerPopup>
    </Drawer>
  );
}
