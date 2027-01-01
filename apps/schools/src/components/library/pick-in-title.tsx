"use client";

import { type AppRoute, useRouter } from "@zoonk/learner-web/i18n/navigation";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useTransition } from "react";

/**
 * A shelf's grade or subject, as the small field at the end of its title. It's as wide as what's picked, and never so
 * wide that a phone breaks the title inside a word: a select is otherwise as wide as its longest option.
 */
export function PickInTitle<Href extends string>({
  current,
  label,
  options,
}: {
  current: string;
  label: string;
  options: readonly { href: AppRoute<Href>; key: string; name: string }[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    options.length > 1 && (
      <NativeSelect
        aria-label={label}
        className="max-sm:max-w-36 [&>select]:field-sizing-content [&>select]:text-ellipsis"
        disabled={isPending}
        onChange={({ target }) => {
          const picked = options.find(({ key }) => key === target.value);

          if (picked) {
            startTransition(() => router.replace(picked.href));
          }
        }}
        value={current}
      >
        {options.map(({ key, name }) => (
          <NativeSelectOption key={key} value={key}>
            {name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    )
  );
}
