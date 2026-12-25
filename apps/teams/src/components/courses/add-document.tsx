"use client";

import { useChange } from "@/components/use-change";
import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { useReadableFiles } from "@zoonk/learn/_components/use-readable-files";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { LinkIcon, PlusIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef, useState } from "react";
import { sendAddress, sendFile } from "./send-files";
import { useCourseRefusals } from "./use-refusals";

const MAX_ADDRESS = 2000;

export function AddDocument({ company, isFirst = false }: { company: string; isFirst?: boolean }) {
  const t = useExtracted();
  const refusals = useCourseRefusals();
  const takeReadable = useReadableFiles();
  const { change, pending, save } = useChange();
  const [isLinking, setIsLinking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <>
      <input
        accept={SOURCE_UPLOAD_ACCEPT}
        aria-label={t("Choose a file")}
        className="sr-only"
        onChange={(event) => {
          for (const file of takeReadable(takeFiles(event.target))) {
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
        <DropdownMenuContent align={isFirst ? "start" : "end"} className="w-56">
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
          saveLabel={t("Add")}
          label={t("Address")}
          maxLength={MAX_ADDRESS}
          onClose={() => setIsLinking(false)}
          onSave={(url) => save(() => sendAddress({ company, url }), { refusals })}
          placeholder="docs.example.com"
          title={t("A page or a folder")}
          value=""
        />
      )}
    </>
  );
}
