"use client";

import { PictureCard } from "@zoonk/learn/_components/picture-card";
import { TitledSheet } from "@zoonk/learn/_components/titled-sheet";
import { DrawerContent } from "@zoonk/ui/components/drawer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { Doors } from "../look/doors";
import { getKindPicture } from "../look/kind-stickers";
import { SendingFiles } from "./sending-files";
import { type ForStudent, useSaveForStudent } from "./use-save-for-student";
import { useWorkFiles } from "./use-work-files";
import { handInOnPaperAction } from "./work-actions";
import { WorkTiles } from "./work-files";

/** For a student with no device: a photo of their page, or just that it's here. */
export function HandInForStudent({ assignmentId, enrollmentId, name, onClose }: ForStudent) {
  const t = useExtracted();
  const camera = useRef<HTMLInputElement>(null);
  const { finish, isSaving, save } = useSaveForStudent({ onClose });

  const done = () => {
    finish();
    showSuccessToast(t("Handed in"));
  };

  const uploads = useWorkFiles({ assignmentId, enrollmentId, onAdded: done });
  const isSending = uploads.pending > 0 || uploads.unsent.length > 0;

  const onPaper = () => {
    if (!isSaving) {
      save(() => handInOnPaperAction({ assignmentId, enrollmentId }), done);
    }
  };

  return (
    <TitledSheet
      onClose={onClose}
      title={t({
        description: "Over the ways to hand in what a student did on paper. {name} is their name.",
        message: "{name}’s page",
        values: { name },
      })}
    >
      <DrawerContent className="pt-2">
        <input
          accept="image/*"
          className="hidden"
          multiple
          onChange={({ target }) => {
            uploads.add([...(target.files ?? [])]);
            target.value = "";
          }}
          ref={camera}
          type="file"
        />
        {isSending ? (
          <WorkTiles>
            <SendingFiles uploads={uploads} />
          </WorkTiles>
        ) : (
          <Doors>
            <PictureCard
              chevron={false}
              open={{ onClick: () => camera.current?.click() }}
              picture={getKindPicture("file")}
              title={t("Take a photo")}
            />
            <PictureCard
              chevron={false}
              open={{ onClick: onPaper }}
              picture={getKindPicture("worksheet")}
              state={isSaving ? "making" : "ready"}
              title={t({
                description:
                  "[button] The student gave the teacher a sheet of paper, with no photo.",
                message: "I have it on paper",
              })}
            />
          </Doors>
        )}
      </DrawerContent>
    </TitledSheet>
  );
}
