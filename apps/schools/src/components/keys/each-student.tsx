"use client";

import { openClassPicturesAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type KeyPictures, KeyStudents } from "./key-students";
import { type SeenClassKeys } from "./use-login-card";

/** A whole class with each one's number, and their pictures only once their teacher asks: others may see this screen. */
export function EachStudent({ classId, keys }: { classId: string; keys: SeenClassKeys }) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [pictures, setPictures] = useState<KeyPictures>([]);
  const isShown = pictures.length > 0;

  const show = () =>
    change(() => openClassPicturesAction({ classId }), {
      onDone: ({ students }) => setPictures(students),
    });

  return (
    <>
      <KeyStudents
        keys={keys}
        onChanged={() => setPictures([])}
        pictures={pictures}
        students={keys.students.toSorted((a, b) => Number(b.isLockedOut) - Number(a.isLockedOut))}
      />
      {keys.students.some(({ way }) => way === "pictures") && (
        <BottomBar>
          <BottomBarActions>
            <Button
              aria-pressed={isShown}
              busy={pending}
              icon={isShown ? <EyeOffIcon aria-hidden="true" /> : <EyeIcon aria-hidden="true" />}
              onClick={() => (isShown ? setPictures([]) : show())}
              size="lg"
              type="button"
              variant="outline"
            >
              {isShown ? t("Hide their pictures") : t("Show their pictures")}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
    </>
  );
}
