"use client";
import { Textarea } from "@zoonk/ui/components/textarea";
import { CoffeeIcon, TrainFrontIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLeading,
  ListRowTitle,
} from "../../_components/list-group";
import { PageSectionTitle } from "../../_components/page";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";

const MAX_LENGTH = 240;

function Example({
  Icon,
  text,
  onChange,
}: {
  Icon: typeof CoffeeIcon;
  text: string;
  onChange: (value: string) => void;
}) {
  return (
    <ListRowButton chevron={false} onClick={() => onChange(text)}>
      <ListRowLeading>
        <ListRowIcon>
          <Icon />
        </ListRowIcon>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{text}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

export function Situation({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  const t = useExtracted();

  const examples = [
    { Icon: CoffeeIcon, text: t("Order breakfast") },
    { Icon: TrainFrontIcon, text: t("Buy a train ticket") },
  ];

  return (
    <>
      <Textarea
        aria-label={t("Choose a situation")}
        className="min-h-32"
        maxLength={MAX_LENGTH}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      <div>
        <PageSectionTitle>{t("Examples")}</PageSectionTitle>
        <ListGroup>
          {examples.map(({ Icon, text }) => (
            <Example key={text} text={text} Icon={Icon} onChange={onChange} />
          ))}
        </ListGroup>
      </div>
    </>
  );
}

export function CallTopics({ topics }: { topics: string[] }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1">
      <PageSectionTitle>{t("What you'll practice")}</PageSectionTitle>
      <ChecklistRows>
        {topics.map((topic) => (
          <ChecklistRow key={topic} done={false}>
            {topic}
          </ChecklistRow>
        ))}
      </ChecklistRows>
    </div>
  );
}
