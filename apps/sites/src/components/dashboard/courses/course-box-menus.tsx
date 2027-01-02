"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ChevronDownIcon, GlobeIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type CourseAudience = "everyone" | "team";

/** A quiet choice under the box's words, which most people leave as it is. */
function ChoiceMenu<Id extends string>({
  disabled,
  icon,
  label,
  onChange,
  options,
  value,
}: {
  disabled: boolean;
  icon?: React.ReactNode;
  label: string;
  onChange: (id: Id) => void;
  options: readonly { id: Id; name: string }[];
  value: Id;
}) {
  const name = options.find(({ id }) => id === value)?.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`${label}: ${name}`}
            className="text-muted-foreground min-w-0"
            disabled={disabled}
            type="button"
            variant="ghost"
          />
        }
      >
        {icon}
        <span className="truncate">{name}</span>
        <ChevronDownIcon aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup onValueChange={(picked: Id) => onChange(picked)} value={value}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.id} value={option.id}>
              {option.name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function useAudiences(): { id: CourseAudience; name: string }[] {
  const t = useExtracted();

  return [
    {
      id: "everyone",
      name: t({
        description: "Beside the box: anyone can open the new course on the company's page.",
        message: "Everyone",
      }),
    },
    {
      id: "team",
      name: t({
        description: "Beside the box: only the company's own people can open the new course.",
        message: "Team only",
      }),
    },
  ];
}

/** Who a new course is for and, with several products, which one it's about. */
export function CourseBoxMenus({
  disabled,
  isForTeam,
  onAudience,
  onProduct,
  productId,
  products,
}: {
  disabled: boolean;
  isForTeam: boolean;
  onAudience: (audience: CourseAudience) => void;
  onProduct: (id: string) => void;
  productId: string | null;
  products: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const audiences = useAudiences();

  return (
    <>
      <ChoiceMenu
        disabled={disabled || productId === null}
        icon={isForTeam ? <LockIcon aria-hidden="true" /> : <GlobeIcon aria-hidden="true" />}
        label={t({
          description: "[audience] Who a company's course is for.",
          message: "Who it’s for",
        })}
        onChange={onAudience}
        options={audiences}
        value={isForTeam ? "team" : "everyone"}
      />
      {!isForTeam && productId && products.length > 1 && (
        <ChoiceMenu
          disabled={disabled}
          label={t("Which product?")}
          onChange={onProduct}
          options={products}
          value={productId}
        />
      )}
    </>
  );
}
