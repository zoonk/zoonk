"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { readDocumentAgainAction } from "@/lib/dashboard/document-actions";
import { type DocumentSummary } from "@zoonk/core/brands/documents/list-brand-documents";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { ConfirmDialog } from "@zoonk/learner-web/components/confirm-dialog";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { safeAsync } from "@zoonk/utils/error";
import { RotateCwIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";
import { usePublish } from "../use-publish";
import { sendDocument } from "./send-document";
import { useRefusalWords } from "./use-refusal-words";

/** An address is read again; a file is sent again. Both change its pages and check its lessons. */
function UpdateDocument({ document }: { document: DocumentSummary }) {
  const t = useExtracted();
  const [pending, startTransition] = useTransition();
  const refusalWords = useRefusalWords();
  const takeReadable = useReadableFiles();

  function readAgain() {
    startTransition(async () => {
      const { data } = await safeAsync(() => readDocumentAgainAction(document.id));

      if (data?.status !== "started") {
        showErrorToast(refusalWords({ kind: "address", status: data?.status ?? "failed" }));
      }
    });
  }

  function replace(picked: readonly File[]) {
    const [file] = takeReadable(picked);

    if (!file) {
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

      if (data?.status !== "added") {
        showErrorToast(refusalWords({ kind: "file", status: data?.status ?? "failed" }));
      }
    });
  }

  return document.origin === "upload" ? (
    <FileButton
      accept={SOURCE_UPLOAD_ACCEPT}
      disabled={pending || document.reading}
      onChange={(event) => replace(takeFiles(event.target))}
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

  const label = t({
    description: "[company-content] Takes a website or a file out of a company's sources.",
    id: "removeCompanyContent",
    message: "Remove",
  });

  return (
    <>
      <Button aria-haspopup="dialog" onClick={() => setOpen(true)} size="bar" variant="outline">
        {label}
      </Button>
      <ConfirmDialog
        busy={publishing}
        confirm={label}
        description={
          document.products.length > 0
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
              )
        }
        onConfirm={remove}
        onOpenChange={setOpen}
        open={open}
        title={t("Remove {title}?", { title: document.title })}
        variant="destructive"
      />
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
