"use client";

import { ChangeFact } from "@/components/company/change-fact";
import { useWorkWords } from "@/components/company/work-words";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { CHOICE_CHIP_CLASS, PICKED_CHIP_CLASS } from "@zoonk/learn/_components/choice-chips";
import { cn } from "@zoonk/ui/lib/utils";
import { type LucideIcon, MapPinIcon, PlusIcon, StoreIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type LawFact = "place" | "size" | "work";

function FactChip({
  children,
  icon: Icon,
  isSaid = true,
  onPress,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  isSaid?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      className={cn(CHOICE_CHIP_CLASS, "press", isSaid && PICKED_CHIP_CLASS)}
      onClick={onPress}
      type="button"
    >
      <Icon aria-hidden="true" className="text-muted-foreground size-4" />
      {children}
    </button>
  );
}

export function LawFactChips({
  company,
  facts,
  placeName,
}: {
  company: string;
  facts: CompanyFacts;
  placeName: string;
}) {
  const t = useExtracted();
  const [editing, setEditing] = useState<LawFact | null>(null);
  const { country, size, work } = facts;
  const words = useWorkWords({ country });

  return (
    <div className="flex flex-wrap gap-2">
      <FactChip icon={MapPinIcon} onPress={() => setEditing("place")}>
        {placeName}
      </FactChip>
      <FactChip icon={UsersIcon} isSaid={size !== null} onPress={() => setEditing("size")}>
        {size === null
          ? t("How many people work there?")
          : t("{count, plural, one {# person} other {# people}}", { count: size })}
      </FactChip>
      {work.map((kind) => (
        <FactChip icon={StoreIcon} key={kind} onPress={() => setEditing("work")}>
          {words[kind]}
        </FactChip>
      ))}
      <FactChip icon={PlusIcon} isSaid={false} onPress={() => setEditing("work")}>
        {work.length > 0
          ? t({
              description:
                "A button. After what a company said it has, such as shops and forklifts: adds more.",
              message: "What else?",
            })
          : t("Do you have shops, an office, forklifts…?")}
      </FactChip>
      {editing && (
        <ChangeFact
          company={company}
          fact={editing}
          facts={facts}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
