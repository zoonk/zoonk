"use client";

import { saveLookAction } from "@/lib/school-look-actions";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { ColorField } from "./color-field";
import { CrestField } from "./crest-field";

const MAX_NAME = 120;

type Look = { color: string | null; crestUrl: string | null; name: string };

export function LookForm({ look, schoolId }: { look: Look; schoolId: string }) {
  const t = useExtracted();
  const nameId = useId();
  const onFailed = useChangeSaveFailed();
  const [saving, startTransition] = useTransition();
  const [name, setName] = useState(look.name);
  const [color, setColor] = useState(look.color);
  const isChanged = name.trim() !== look.name || color !== look.color;

  function save() {
    startTransition(async () => {
      const { data } = await safeAsync(() => saveLookAction({ color, name, schoolId }));

      if (data?.status === "ready") {
        showSuccessToast(
          t({
            description: "[item-status] What someone just changed was saved.",
            message: "Saved",
          }),
        );
      } else {
        onFailed();
      }
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <CrestField color={color} crestUrl={look.crestUrl} name={name} schoolId={schoolId} />
      <form
        className="flex flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <Field>
          <FieldLabel htmlFor={nameId}>
            {t({
              description: "[profile-or-buddy-name] What a person, a class or a role is called.",
              message: "Name",
            })}
          </FieldLabel>
          <Input
            autoComplete="off"
            id={nameId}
            maxLength={MAX_NAME}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </Field>
        <ColorField onChange={setColor} saved={look.color} value={color} />
        <Button
          busy={saving}
          className="self-start"
          disabled={!isChanged || !name.trim()}
          type="submit"
        >
          {t("Save")}
        </Button>
      </form>
    </div>
  );
}

export function LookFormSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-8">
      <Skeleton className="size-14 rounded-[22%]" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-12 rounded-sm" />
        <Skeleton className="h-9 w-full rounded-md" />
      </div>
      <Skeleton className="h-9 w-64 rounded-md" />
    </div>
  );
}
