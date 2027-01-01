"use client";

import { useCompany } from "@/components/app/company-context";
import { useDueWords } from "@/components/given/day";
import { toFacePerson } from "@/components/look/to-face-person";
import { getPathPath } from "@/lib/month-paths";
import { getCoursePath, getProposalPath } from "@/lib/training-paths";
import { CourseChip, CourseCover, CourseShelf } from "@zoonk/learn/_components/course-cover";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { Spinner } from "@zoonk/ui/components/spinner";
import { ChevronDownIcon, ShieldCheckIcon, SparklesIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type OnShelf, type Under, byName, byNextDay } from "./list-shelf";

/** More than these get smaller covers and an order to pick. */
const MANY = 20;
const FACE_SIZE = 20;

const ORDERS = { name: byName, nextDay: byNextDay } as const;

type Order = keyof typeof ORDERS;

function NextDay({ day, today }: { day: Date; today: Date }) {
  const toDay = useDueWords(today);
  return <span className="font-mono tabular-nums">{toDay(day)}</span>;
}

function UnderCover({ today, under }: { today: Date | null; under: NonNullable<Under> }) {
  const t = useExtracted();

  switch (under.kind) {
    case "people":
      return (
        <>
          <PeopleMeter done={under.done} total={under.people} underWay={under.started} />
          {today && under.dueOn && under.done < under.people && (
            <NextDay day={under.dueOn} today={today} />
          )}
        </>
      );
    case "faces":
      return (
        <FaceStack
          count={under.people}
          most={3}
          people={under.faces.map((person) => toFacePerson(person))}
          size={FACE_SIZE}
        />
      );
    case "lessons":
      return t("{count, plural, one {# lesson} other {# lessons}}", { count: under.count });
    case "making":
      return (
        <span className="flex items-center gap-1.5">
          <Spinner aria-hidden="true" />
          {t("Getting ready…")}
        </span>
      );
    case "anyone":
      return (
        <span className="flex items-center gap-1.5">
          <UsersIcon aria-hidden="true" className="size-3.5" />
          {t({
            description: "Under a course anybody at the company may take without being given it.",
            message: "Anyone",
          })}
        </span>
      );
    case "inPerson":
      return t({
        description: "Under a course only a person can teach, in a room.",
        message: "In person",
      });
    case "needsRules":
      return (
        <span className="text-warning-text">
          {t({
            description:
              "Under a law's course that waits for what only the company can say, such as who to tell.",
            message: "Needs your rules",
          })}
        </span>
      );
    default:
      return under satisfies never;
  }
}

function useChipWords() {
  const t = useExtracted();

  return {
    changed: t({
      description: "On a course people have, or its document: the document says something new.",
      message: "Changed",
    }),
    draft: t("Draft"),
    suggested: t("Draft"),
  };
}

function toHref(company: string, { id, kind }: OnShelf): string {
  if (kind === "proposal") {
    return getProposalPath({ company, proposalId: id });
  }

  return kind === "month" ? getPathPath(company, id) : getCoursePath({ company, trainingId: id });
}

function Cover({ company, item, today }: { company: string; item: OnShelf; today: Date | null }) {
  const t = useExtracted();
  const color = useCompany()?.current.color;
  const words = useChipWords();
  const { chip, isRequired, kind, picture, title, under } = item;
  const isDraft = chip === "draft" || chip === "suggested";

  return (
    <CourseCover
      chip={
        chip && (
          <CourseChip>
            {chip === "suggested" && (
              <>
                <SparklesIcon aria-hidden="true" />
                <span className="sr-only">{t("Suggested by your AI")}</span>
              </>
            )}
            {words[chip]}
          </CourseChip>
        )
      }
      ground={isRequired ? "neutral" : { company: color }}
      isDraft={isDraft}
      mark={
        isRequired && (
          <ShieldCheckIcon
            aria-label={t({
              description: "On the cover of a course a law asks for.",
              message: "Required by law",
            })}
            className="size-4"
          />
        )
      }
      open={{ href: toHref(company, item) }}
      picture={picture ?? (kind === "month" ? getSticker("id badge") : null)}
      title={title}
    >
      {under && <UnderCover today={today} under={under} />}
    </CourseCover>
  );
}

function OrderMenu({ onChange, order }: { onChange: (order: Order) => void; order: Order }) {
  const t = useExtracted();

  const names: Record<Order, string> = {
    name: t({ description: "Orders a company's courses by their names.", message: "By name" }),
    nextDay: t({
      description: "Orders a company's courses by the day each is for, the nearest first.",
      message: "Next day first",
    }),
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button className="text-muted-foreground" edge="end" size="sm" variant="ghost">
            {names[order]}
            <ChevronDownIcon aria-hidden="true" data-icon="inline-end" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup onValueChange={(value: Order) => onChange(value)} value={order}>
          {(["nextDay", "name"] as const).map((one) => (
            <DropdownMenuRadioItem key={one} value={one}>
              {names[one]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What a company has to learn, as covers. `tabs` stand over them, with an order to pick once they're many. */
export function Shelf({
  company,
  items,
  tabs,
  today,
}: {
  company: string;
  items: readonly OnShelf[];
  tabs?: React.ReactNode;
  /** Null for whoever leads nobody, who sees no days. */
  today: Date | null;
}) {
  const [order, setOrder] = useState<Order>("nextDay");
  const isMany = items.length > MANY;

  return (
    <>
      {(tabs || isMany) && (
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 flex-1">{tabs}</div>
          {isMany && <OrderMenu onChange={setOrder} order={order} />}
        </div>
      )}
      <CourseShelf size={isMany ? "small" : "large"}>
        {items.toSorted(ORDERS[order]).map((item) => (
          <Cover company={company} item={item} key={`${item.kind}:${item.id}`} today={today} />
        ))}
      </CourseShelf>
    </>
  );
}
