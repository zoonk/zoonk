"use client";

import { SOURCE_UPLOAD_ACCEPT } from "@zoonk/core/library/sources/source-limits";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { takeFiles } from "@zoonk/ui/lib/take-files";
import { FileTextIcon, LinkIcon, type LucideIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { type CourseMaterial, type Picked } from "./use-course-material";

function Way({
  children,
  icon: Icon,
  onClick,
}: {
  children: string;
  icon: LucideIcon;
  onClick: () => void;
}) {
  return (
    <ListRowButton chevron={false} onClick={onClick}>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{children}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

export function BringDocuments({
  documents,
  material,
  onClose,
  onLink,
}: {
  documents: readonly Picked[];
  material: CourseMaterial;
  onClose: () => void;
  onLink: () => void;
}) {
  const t = useExtracted();
  const input = useRef<HTMLInputElement>(null);

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Your documents")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <input
            accept={SOURCE_UPLOAD_ACCEPT}
            aria-label={t("Choose a file")}
            className="sr-only"
            multiple
            onChange={(event) => {
              material.addFiles(takeFiles(event.target));
              onClose();
            }}
            ref={input}
            tabIndex={-1}
            type="file"
          />
          <ListGroup>
            <Way icon={UploadIcon} onClick={() => input.current?.click()}>
              {t("A file")}
            </Way>
            <Way icon={LinkIcon} onClick={onLink}>
              {t("A page or a folder")}
            </Way>
            {documents.map((document) => (
              <Way
                icon={FileTextIcon}
                key={document.id}
                onClick={() => {
                  material.pick(document);
                  onClose();
                }}
              >
                {document.title}
              </Way>
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
