"use client";

import { saveLookAction } from "@/lib/school-look-actions";
import { useSettingChange } from "@/lib/use-setting-change";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { useId, useOptimistic } from "react";
import { ColorField } from "./color-field";
import { CrestField } from "./crest-field";
import { TypedSetting } from "./typed-setting";

const MAX_NAME = 120;

type Look = { color: string | null; crestUrl: string | null; name: string };

export function LookForm({ look, schoolId }: { look: Look; schoolId: string }) {
  const t = useExtracted();
  const nameId = useId();
  const { change: changeColor } = useSettingChange();
  const { change: changeName, pending } = useSettingChange();
  const [{ color, crestUrl, name }, show] = useOptimistic(look);

  function save(change: typeof changeName, next: Partial<Pick<Look, "color" | "name">>) {
    change(() => saveLookAction({ color, name, schoolId, ...next }), {
      show: () => show((now) => ({ ...now, ...next })),
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <CrestField color={color} crestUrl={crestUrl} name={name} schoolId={schoolId} />
      <Field>
        <FieldLabel htmlFor={nameId}>
          {t({
            description: "[item-name] What a school, a class, a subject or a role is called.",
            id: "itemName",
            message: "Name",
          })}
        </FieldLabel>
        <TypedSetting
          busy={pending}
          id={nameId}
          maxLength={MAX_NAME}
          onSave={(typed) => save(changeName, { name: typed })}
          required
          saved={name}
        />
      </Field>
      <ColorField
        onChange={(picked) => save(changeColor, { color: picked })}
        saved={look.color}
        value={color}
      />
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
