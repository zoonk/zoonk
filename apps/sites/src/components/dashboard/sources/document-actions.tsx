"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { readDocumentAgainAction } from "@/lib/dashboard/document-actions";
import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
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
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";
import { usePublish } from "../use-publish";
import { isReadableFile, sendDocument } from "./send-document";
import { useDailyLimitWords } from "./use-daily-limit-words";

/** An address is read again; a file is sent again. Both change its pages and check its lessons. */
function UpdateDocument({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const failed = t("That didn’t go through. Try again.");
  const limited = useDailyLimitWords();

  function readAgain() {
    startTransition(async () => {
      const { data } = await safeAsync(() => readDocumentAgainAction(document.id));

      if (data?.status !== "started") {
        showErrorToast(data?.status === "limited" ? limited : failed);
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
      <span className="max-lg:sr-only">
        {t({ description: "Reads a website's pages again now.", message: "Read again" })}
      </span>
    </Button>
  );
}

function RemoveDocument({ document, lessons }: { document: DocumentSummary; lessons: number }) {
  const t = useExtracted();
  const router = useRouter();
  const format = useFormatter();
  const [open, setOpen] = useState(false);
  const { publish, publishing } = usePublish();

  const products = format.list(document.products.map((product) => product.name));

  function remove() {
    publish({
      message: t("Removed"),
      onPublished: () => router.replace("/dashboard/sources"),
      save: () =>
        publishEditAction({
          archive: true,
          id: document.id,
          model: "BrandDocument",
          was: { productIds: document.products.map((product) => product.id) },
        }),
    });
  }

  return (
    <>
      <Button onClick={() => setOpen(true)} size="bar" variant="outline">
        {t({
          description: "[company-content] Takes a website or a file out of a company's sources.",
          id: "removeCompanyContent",
          message: "Remove",
        })}
      </Button>
      <AlertDialog onOpenChange={setOpen} open={open}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("Remove {title}?", { title: document.title })}</AlertDialogTitle>
            <AlertDialogDescription>
              {document.products.length > 0
                ? t({
                    description:
                      "Before a company takes out one of its websites: the products it brought, and their courses, go too. {products} is one name or a list.",
                    message:
                      "{count, plural, one {{products} and its courses leave your page too.} other {{products} and their courses leave your page too.}} People who started a course keep it.",
                    values: { count: document.products.length, products },
                  })
                : t(
                    "{count, plural, =0 {New lessons won’t use it.} one {The lesson written from it stays. New ones won’t use it.} other {The # lessons written from it stay. New ones won’t use it.}}",
                    { count: lessons },
                  )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("Cancel")}</AlertDialogCancel>
            <AlertDialogAction busy={publishing} enter="off" onClick={remove} variant="destructive">
              {t({
                description:
                  "[company-content] Takes a website or a file out of a company's sources.",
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
      {!document.website?.isMain && <RemoveDocument document={document} lessons={lessons} />}
      <UpdateDocument document={document} />
    </>
  );
}
