"use client";

import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { cn } from "@zoonk/ui/lib/utils";
import { FileTextIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CV_TYPES } from "./use-cv-import";

/** The file that fills the page, and where LinkedIn keeps one. */
export function CvSheet({
  onClose,
  onFile,
}: {
  onClose: () => void;
  onFile: (file: File) => void;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup initialFocus={false}>
        <SheetHeader>
          <DrawerTitle>
            {t({
              description: "Fills somebody's page from their CV. A button.",
              message: "Add your CV",
            })}
          </DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2">
          <label
            className={cn(
              "border-input hover:bg-muted/50 flex w-full cursor-pointer flex-col items-center gap-3 rounded-xl border border-dashed px-6 py-12 transition-colors",
              "has-focus-visible:border-ring has-focus-visible:ring-ring/50 has-focus-visible:ring-[3px]",
            )}
          >
            <FileTextIcon aria-hidden="true" className="text-muted-foreground size-8" />
            <span className="flex flex-col items-center gap-1 text-center">
              <span className="text-base font-semibold tracking-tight">
                {t({ description: "Opens the files on the device.", message: "Choose a file" })}
              </span>
              <span className="text-muted-foreground text-sm text-balance">
                {t({
                  description:
                    "Under “Choose a file”: which files fill somebody's page. LinkedIn is the site.",
                  message: "Your CV, or your LinkedIn page saved as a PDF",
                })}
              </span>
            </span>
            <input
              accept={CV_TYPES}
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";

                if (file) {
                  onFile(file);
                }
              }}
              type="file"
            />
          </label>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
