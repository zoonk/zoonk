"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
  DrawerTrigger,
} from "@zoonk/ui/components/drawer";
import { PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { useAppLocale } from "../../_utils/locale";
import { RequestMaterialBox } from "../../research/request-material-box";
import { type AttachedSource, type GoalAttachActions } from "../onboarding-actions";

export function EditMaterial({
  attach,
  disabled,
  onSave,
  sources,
}: {
  attach: GoalAttachActions;
  disabled: boolean;
  onSave: (sources: AttachedSource[]) => void;
  sources: AttachedSource[];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const open = useRef(false);
  const kept = sources.filter((item) => item.readStatus !== "unreadable");
  const title = t("Your material");

  return (
    <Drawer
      onOpenChange={(shown) => {
        open.current = shown;
      }}
    >
      <DrawerTrigger
        render={
          <Button
            aria-label={t("Edit {field}", { field: title })}
            className="text-muted-foreground -my-2 shrink-0"
            disabled={disabled}
            edge="end"
            size="icon"
            variant="ghost"
          />
        }
      >
        <PencilIcon aria-hidden="true" />
      </DrawerTrigger>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>{title}</DrawerTitle>
        </DrawerHeader>
        <DrawerContent className="flex flex-col gap-4">
          <RequestMaterialBox
            action={t("Save")}
            attach={attach}
            busy={disabled}
            language={language}
            retained={kept}
            onReady={(items) => {
              if (open.current) {
                onSave(items);
              }
            }}
          />
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
