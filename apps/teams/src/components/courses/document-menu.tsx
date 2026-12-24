"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useChange } from "@/components/use-change";
import { readAgainAction, skipUnreadAction, takeOutAction } from "@/lib/actions/document-actions";
import { askToSignAction } from "@/lib/actions/training-actions";
import { getDraftPath } from "@/lib/training-paths";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { ACCEPTED_FILES, sendFile, useReadableFiles } from "./send-files";
import { useCourseRefusals } from "./use-refusals";

type MenuDocument = {
  id: string;
  isFile: boolean;
  isReading: boolean;
  title: string;
  /** Every page of it was read, so people can sign it. */
  isWhole: boolean;
  unreadPages: readonly number[];
};

export function DocumentMenu({
  company,
  document: { id: documentId, isFile, isReading, isWhole, title, unreadPages },
}: {
  company: string;
  document: MenuDocument;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const takeReadable = useReadableFiles();
  const { change, pending } = useChange();
  const [isLeaving, setIsLeaving] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();

  return (
    <>
      <input
        accept={ACCEPTED_FILES}
        aria-label={t("Choose a file")}
        className="sr-only"
        onChange={(event) => {
          const [file] = takeReadable([...(event.target.files ?? [])]);
          event.target.value = "";

          if (file) {
            change(() => sendFile({ company, file, replaces: documentId }), { refusals });
          }
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description: "Opens what can be done with a document. {title} is its name.",
                message: "More for {title}",
                values: { title },
              })}
              busy={pending}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-sm"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end">
          {isWhole && (
            <DropdownMenuItem
              onClick={() =>
                change(() => askToSignAction(company, { documentId }), {
                  onReady: ({ trainingId }) => router.push(getDraftPath({ company, trainingId })),
                  refusals,
                })
              }
            >
              {t({
                description:
                  "Makes a document, such as a handbook, something a company can give people to read and sign.",
                message: "Ask people to sign it",
              })}
            </DropdownMenuItem>
          )}
          {isFile && (
            <DropdownMenuItem onClick={() => input.current?.click()}>
              {t({
                description: "Puts a newer file in the place of a document.",
                message: "Send a newer one",
              })}
            </DropdownMenuItem>
          )}
          {!isFile && !isReading && (
            <DropdownMenuItem
              onClick={() => change(() => readAgainAction(company, { documentId }), { refusals })}
            >
              {t("Read it again")}
            </DropdownMenuItem>
          )}
          {unreadPages.length > 0 && (
            <DropdownMenuItem
              onClick={() => change(() => skipUnreadAction(company, { documentId }), { refusals })}
            >
              {t("Use it without those pages")}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setIsLeaving(true)}>{t("Take it out")}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {isLeaving && (
        <ConfirmDialog
          action={t("Take it out")}
          busy={pending}
          description={t("The courses written from it stay as they are.")}
          onClose={() => setIsLeaving(false)}
          onConfirm={() =>
            change(() => takeOutAction(company, { documentId }), {
              onReady: () => setIsLeaving(false),
              refusals,
            })
          }
          title={t({
            description: "Asks before a document leaves a company's list. {title} is its name.",
            message: "Take out {title}?",
            values: { title },
          })}
        />
      )}
    </>
  );
}
