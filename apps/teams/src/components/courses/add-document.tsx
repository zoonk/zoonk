"use client";

import { useChange } from "@/components/use-change";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { LinkIcon, PlusIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { ACCEPTED_FILES, sendAddress, sendFile, useReadableFiles } from "./send-files";
import { useCourseRefusals } from "./use-refusals";

const MAX_ADDRESS = 2000;

/** Adds files, or an address we read again every week. No course reads one until somebody picks it. */
export function AddDocument({
  company,
  isFirst = false,
}: {
  company: string;
  /** There are none yet, so it's all there is to do on the page. */
  isFirst?: boolean;
}) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const takeReadable = useReadableFiles();
  const { change, pending } = useChange();
  const [isLinking, setIsLinking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        accept={ACCEPTED_FILES}
        aria-label={t("Choose a file")}
        className="sr-only"
        onChange={(event) => {
          const files = takeReadable([...(event.target.files ?? [])]);
          event.target.value = "";

          for (const file of files) {
            change(() => sendFile({ company, file }), { refusals });
          }
        }}
        multiple
        ref={input}
        tabIndex={-1}
        type="file"
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            isFirst ? (
              <Button busy={pending} size="lg">
                {t({
                  description: "A button. On a page with no documents yet.",
                  message: "Add documents",
                })}
              </Button>
            ) : (
              <Button
                busy={pending}
                icon={<PlusIcon aria-hidden="true" />}
                size="bar"
                variant="outline"
              >
                {t({ description: "Adds a document to a company's.", message: "Add" })}
              </Button>
            )
          }
        />
        <DropdownMenuContent align={isFirst ? "start" : "end"}>
          <DropdownMenuItem onClick={() => input.current?.click()}>
            <UploadIcon aria-hidden="true" />
            {t("A file")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setIsLinking(true)}>
            <LinkIcon aria-hidden="true" />
            {t("A page or a folder")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {isLinking && (
        <EditTextDialog
          action={t("Add")}
          label={t("Address")}
          maxLength={MAX_ADDRESS}
          onClose={() => setIsLinking(false)}
          onSave={async (url) => {
            const added = await sendAddress({ company, url });

            if (added.status !== "ready") {
              change(async () => added, { refusals });
            }

            return added.status === "ready";
          }}
          placeholder="docs.example.com"
          title={t("A page or a folder")}
          value=""
        />
      )}
    </>
  );
}
