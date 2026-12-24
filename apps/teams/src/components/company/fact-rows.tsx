"use client";

import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LOCALE_LABELS } from "@zoonk/utils/locale";
import {
  GlobeIcon,
  LanguagesIcon,
  type LucideIcon,
  MapPinIcon,
  PencilIcon,
  StoreIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { type FactId } from "./fact-sheets";
import { getPlaceName } from "./fact-words";
import { useWorkWords } from "./work-words";

function FactRow({
  children,
  description,
  isMissing = false,
  mark,
  onEdit,
}: {
  children: React.ReactNode;
  description?: string | null;
  /** A question nobody answered yet, in place of a fact. */
  isMissing?: boolean;
  mark: React.ReactNode;
  onEdit: () => void;
}) {
  return (
    <ListRowButton chevron={false} onClick={onEdit}>
      <ListRowIcon>{mark}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle className={isMissing ? "text-muted-foreground" : undefined}>
          {children}
        </ListRowTitle>
        {description && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
      <PencilIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 shrink-0 self-center"
      />
    </ListRowButton>
  );
}

function icon(Icon: LucideIcon) {
  return <Icon aria-hidden="true" />;
}

/** What a company says of itself, each one a press away from changing. */
export function FactRows({
  description,
  facts,
  onEdit,
}: {
  /** One line its own website says of it. */
  description?: string | null;
  facts: CompanyFacts;
  onEdit: (fact: FactId) => void;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const format = useFormatter();
  const words = useWorkWords();
  const later = useWorkWords("inside");
  const { color, languages, name, size, work } = facts;

  return (
    <ListGroup>
      <FactRow
        description={description}
        isMissing={!name}
        mark={icon(GlobeIcon)}
        onEdit={() => onEdit("name")}
      >
        {name || t("What’s its name?")}
      </FactRow>
      <FactRow mark={icon(MapPinIcon)} onEdit={() => onEdit("place")}>
        {getPlaceName({ facts, locale })}
      </FactRow>
      <FactRow isMissing={!size} mark={icon(UsersIcon)} onEdit={() => onEdit("size")}>
        {size
          ? t("{count, plural, one {# person} other {# people}}", { count: size })
          : t("How many people work there?")}
      </FactRow>
      <FactRow isMissing={work.length === 0} mark={icon(StoreIcon)} onEdit={() => onEdit("work")}>
        {work.length > 0
          ? format.list(work.map((kind, index) => (index === 0 ? words : later)[kind]))
          : t("What does your company have?")}
      </FactRow>
      <FactRow mark={icon(LanguagesIcon)} onEdit={() => onEdit("languages")}>
        {languages.map((language) => LOCALE_LABELS[language]).join(", ")}
      </FactRow>
      <FactRow
        mark={
          <span
            className="ring-foreground/10 bg-foreground block size-4 rounded-full ring-1 ring-inset"
            style={color ? { backgroundColor: color } : undefined}
          />
        }
        onEdit={() => onEdit("color")}
      >
        {t("Color")}
      </FactRow>
    </ListGroup>
  );
}
