"use client";

import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import {
  readDocumentAgainAction,
  removeDocumentAction,
} from "@zoonk/dashboard/documents/document-actions";
import { isReadableFile, sendDocument } from "@zoonk/dashboard/documents/send-document";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@zoonk/ui/components/alert-dialog";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { RotateCwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";

/** An address is read again; a file is sent again. Both change its pages and check its lessons. */
function UpdateDocument({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const failed = t("That didn’t go through. Try again.");

  function readAgain() {
    startTransition(async () => {
      const { data } = await safeAsync(() => readDocumentAgainAction(document.id));

      if (data?.status !== "started") {
        showErrorToast(failed);
      }
    });
  }

  function replace(file: File | undefined) {
    if (!file) {
      return;
    }

    if (!isReadableFile(file)) {
      showErrorToast(t("Use a PDF, Word, PowerPoint, text or image file up to 20 MB."));
      return;
    }

    startTransition(async () => {
      const { data } = await safeAsync(() =>
        sendDocument({
          documentId: document.id,
          material: { file, kind: "file" },
          use: document.use,
        }),
      );

      if (data?.status === "added") {
        router.refresh();
      } else {
        showErrorToast(failed);
      }
    });
  }

  return document.origin === "upload" ? (
    <FileButton
      accept={SOURCE_UPLOAD_CONTENT_TYPES.join(",")}
      disabled={pending || document.reading}
      onChange={(event) => {
        replace(event.target.files?.[0]);
        event.target.value = "";
      }}
      size="bar"
    >
      {t({ description: "Puts a newer file in the place of this one.", message: "Replace" })}
    </FileButton>
  ) : (
    <Button
      busy={pending}
      disabled={document.reading}
      icon={<RotateCwIcon aria-hidden="true" />}
      onClick={readAgain}
      size="bar"
      variant="outline"
    >
      {t({ description: "Reads a website's pages again now.", message: "Read again" })}
    </Button>
  );
}

function RemoveDocument({ document, lessons }: { document: DocumentSummary; lessons: number }) {
  const t = useExtracted();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  function remove() {
    startTransition(async () => {
      const { data } = await safeAsync(() => removeDocumentAction(document.id));

      if (data?.status === "removed") {
        router.replace("/dashboard/docs");
      } else {
        showErrorToast(t("That didn’t go through. Try again."));
      }
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} size="bar" variant="outline">
        {t({
          description: "[company-content] Takes a document out of a company's docs.",
          id: "removeCompanyContent",
          message: "Remove",
        })}
      </Button>
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Remove {title}?", { title: document.title })}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "{count, plural, =0 {New lessons won’t use it.} one {The lesson written from it stays. New ones won’t use it.} other {The # lessons written from it stay. New ones won’t use it.}}",
                { count: lessons },
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction busy={pending} enter="off" onClick={remove} variant="destructive">
              {t({
                description: "[company-content] Takes a document out of a company's docs.",
                id: "removeCompanyContent",
                message: "Remove",
              })}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function DocumentActions({
  document,
  lessons,
}: {
  document: DocumentSummary;
  lessons: number;
}) {
  return (
    <>
      <RemoveDocument document={document} lessons={lessons} />
      <UpdateDocument document={document} />
    </>
  );
}
