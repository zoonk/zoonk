"use client";

import { findLawCard, findRequirement } from "@zoonk/core/requirements/requirements";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import {
  ArmchairIcon,
  CrossIcon,
  FileLockIcon,
  FishIcon,
  FlameIcon,
  ForkliftIcon,
  GiftIcon,
  HandIcon,
  type LucideIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  WarehouseIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { FINCH_HOME, MAYA, PageHead, Row, TeamPage } from "./team-frame";

type Ready = { card: string; icon: LucideIcon };
type Trained = Ready & { all: number; done: number };

/** A course that answers a law, with its card's own name and number of lessons. */
export function LawRow({ card: id, icon, sub }: Ready & { sub?: string }) {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const card = findRequirement(id);

  return (
    <Row
      end={t({
        description: "Beside a course's name: how many lessons it has.",
        message: "{count, plural, one {# lesson} other {# lessons}}",
        values: { count: card?.lessons.length ?? 0 },
      })}
      icon={icon}
      sub={sub}
    >
      {card?.name[locale] ?? card?.name.en}
    </Row>
  );
}

/** A company's list in one place, with the names and the laws its cards give. Everybody in it is made up. */
function RequiredPlace({
  company,
  laws,
  person,
  ready,
}: {
  company: { color: string; name: string };
  laws: readonly Trained[];
  person: string;
  ready: readonly Ready[];
}) {
  const t = useExtracted("teamDemo");
  const locale = useAppLocale();
  const all = laws.reduce((sum, law) => sum + law.all, 0);
  const done = laws.reduce((sum, law) => sum + law.done, 0);

  return (
    <TeamPage company={company} current="more" person={{ ...MAYA, name: person }}>
      <div className="flex items-center justify-between gap-4">
        <PageHead>
          {t({
            description: "The page of training a law or the company makes everybody do.",
            message: "Required",
          })}
        </PageHead>
        <Button size="bar" variant="outline">
          <PlusIcon aria-hidden="true" data-icon="inline-start" />
          {t("Add")}
        </Button>
      </div>
      <div className="flex flex-col gap-4">
        <span className="flex items-baseline gap-2.5">
          <BigQuantity>{`${Math.floor((done / all) * 100)}%`}</BigQuantity>
          <span className="text-muted-foreground">
            {t({
              description:
                "After a percentage: how much of the training listed under it a company's people took. Never say it's how much of a law is met.",
              message: "of the training below",
            })}
          </span>
        </span>
        <Meter className="h-2">
          <MeterFill className="bg-success" share={done / all} />
        </Meter>
      </div>
      <ListGroup>
        {laws.map((law) => {
          const card = findLawCard(law.card);

          return (
            <Row
              end={t("{done} of {all}", { all: String(law.all), done: String(law.done) })}
              icon={law.icon}
              key={law.card}
              sub={card?.texts[0]?.name}
            >
              {card?.name[locale] ?? card?.name.en}
            </Row>
          );
        })}
      </ListGroup>
      {ready.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Ready to give")}</PageSectionTitle>
          <ListGroup>
            {ready.map(({ card, icon }) => (
              <LawRow card={card} icon={icon} key={card} />
            ))}
          </ListGroup>
        </PageSection>
      )}
    </TeamPage>
  );
}

export function RequiredBrazil() {
  return (
    <RequiredPlace
      company={{ color: "#b4501e", name: "Móveis Araucária" }}
      laws={[
        { all: 212, card: "br-harassment", done: 198, icon: ShieldCheckIcon },
        { all: 212, card: "br-personal-data", done: 212, icon: FileLockIcon },
        { all: 36, card: "br-machines", done: 31, icon: WarehouseIcon },
        { all: 14, card: "br-heights", done: 11, icon: HandIcon },
        { all: 18, card: "br-safety-basics", done: 18, icon: FlameIcon },
        { all: 9, card: "br-forklifts", done: 9, icon: ForkliftIcon },
      ]}
      person="Luiza Prado"
      ready={[]}
    />
  );
}

export function RequiredStates() {
  return (
    <RequiredPlace
      company={FINCH_HOME}
      laws={[
        { all: 148, card: "us-harassment-new-york", done: 141, icon: ShieldCheckIcon },
        { all: 41, card: "us-shop-violence-new-york", done: 41, icon: StoreIcon },
        { all: 9, card: "us-forklifts", done: 9, icon: ForkliftIcon },
      ]}
      person={MAYA.name}
      ready={[
        { card: "us-phishing-cards", icon: FishIcon },
        { card: "us-customer-data", icon: FileLockIcon },
        { card: "us-ai-at-work", icon: SparklesIcon },
      ]}
    />
  );
}

export function RequiredEurope() {
  return (
    <RequiredPlace
      company={{ color: "#2f4b8f", name: "Lindenhof Möbel" }}
      laws={[
        { all: 96, card: "eu-ai-at-work", done: 88, icon: SparklesIcon },
        { all: 120, card: "eu-personal-data", done: 120, icon: FileLockIcon },
        { all: 64, card: "eu-office-safety", done: 61, icon: ArmchairIcon },
      ]}
      person="Greta Vogel"
      ready={[
        { card: "eu-phishing", icon: FishIcon },
        { card: "eu-corruption", icon: GiftIcon },
      ]}
    />
  );
}

export function RequiredKingdom() {
  return (
    <RequiredPlace
      company={{ color: "#5a3d8a", name: "Harrow & Pine" }}
      laws={[
        { all: 85, card: "gb-fire", done: 79, icon: FlameIcon },
        { all: 85, card: "gb-safety-basics", done: 85, icon: ShieldCheckIcon },
        { all: 32, card: "gb-screens", done: 30, icon: ArmchairIcon },
        { all: 6, card: "gb-first-aid", done: 6, icon: CrossIcon },
        { all: 7, card: "gb-forklifts", done: 7, icon: ForkliftIcon },
      ]}
      person="Isla Brennan"
      ready={[]}
    />
  );
}
