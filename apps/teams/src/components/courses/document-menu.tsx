"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { MoreMenu } from "@/components/more-menu";
import { useChange } from "@/components/use-change";
import { readAgainAction, skipUnreadAction, takeOutAction } from "@/lib/actions/document-actions";
import { askToSignAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { DOCUMENTS_PATH, getCoursePath } from "@/lib/training-paths";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import {
  FileMinusIcon,
  FileSignatureIcon,
  RefreshCwIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { sendFile } from "./send-files";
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
        accept={SOURCE_UPLOAD_ACCEPT}
        aria-label={t("Choose a file")}
        className="sr-only"
        onChange={(event) => {
          const [file] = takeReadable(takeFiles(event.target));

          if (file) {
            change(() => sendFile({ company, file, replaces: documentId }), { refusals });
          }
        }}
        ref={input}
        tabIndex={-1}
        type="file"
      />
      <MoreMenu busy={pending}>
        {isWhole && (
          <DropdownMenuItem
            onClick={() =>
              change(() => askToSignAction(company, { documentId }), {
                onReady: ({ trainingId }) => router.push(getCoursePath({ company, trainingId })),
                refusals,
              })
            }
          >
            <FileSignatureIcon aria-hidden="true" />
            {t({
              description:
                "Makes a document, such as a handbook, something a company can give people to read and sign.",
              message: "Ask people to sign it",
            })}
          </DropdownMenuItem>
        )}
        {isFile && (
          <DropdownMenuItem onClick={() => input.current?.click()}>
            <UploadIcon aria-hidden="true" />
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
            <RefreshCwIcon aria-hidden="true" />
            {t({
              description: "[scan] A button. Has a document the company sent read once more.",
              message: "Read it again",
            })}
          </DropdownMenuItem>
        )}
        {unreadPages.length > 0 && (
          <DropdownMenuItem
            onClick={() => change(() => skipUnreadAction(company, { documentId }), { refusals })}
          >
            <FileMinusIcon aria-hidden="true" />
            {t("Use it without those pages")}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setIsLeaving(true)} variant="destructive">
          <Trash2Icon aria-hidden="true" />
          {t({
            description: "[button] A button. Takes something out of a course or a first month.",
            message: "Take it out",
          })}
        </DropdownMenuItem>
      </MoreMenu>
      {isLeaving && (
        <ConfirmDialog
          action={t({
            description: "[button] A button. Takes something out of a course or a first month.",
            message: "Take it out",
          })}
          busy={pending}
          description={t("The courses written from it stay as they are.")}
          onClose={() => setIsLeaving(false)}
          onConfirm={() =>
            change(() => takeOutAction(company, { documentId }), {
              onReady: () => router.push(getCompanyPath(company, DOCUMENTS_PATH)),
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
