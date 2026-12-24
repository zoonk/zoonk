"use client";

import { useChange } from "@/components/use-change";
import { makePathAction } from "@/lib/actions/path-actions";
import { getPathPath } from "@/lib/month-paths";
import { type listPaths } from "@zoonk/core/teams/path/see-paths";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  CalendarDaysIcon,
  HeadsetIcon,
  LaptopIcon,
  type LucideIcon,
  PlusIcon,
  StethoscopeIcon,
  StoreIcon,
  WarehouseIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { useGivenTo } from "./given-to";
import { usePathRefusals } from "./row-words";

type Path = z.output<typeof listPaths.output>[number];

/** One of ours to start from, by its id in core. */
type ReadyId = "call-center" | "clinic" | "office" | "shop" | "warehouse";

const ICONS: Record<ReadyId, LucideIcon> = {
  "call-center": HeadsetIcon,
  clinic: StethoscopeIcon,
  office: LaptopIcon,
  shop: StoreIcon,
  warehouse: WarehouseIcon,
};

function useReadyNames(): readonly { id: ReadyId; name: string }[] {
  const t = useExtracted();

  return [
    { id: "shop", name: t({ description: "Where somebody works.", message: "At a shop" }) },
    {
      id: "call-center",
      name: t({
        description: "What somebody does at work, by phone or chat.",
        message: "Answering customers",
      }),
    },
    { id: "office", name: t({ description: "Where somebody works.", message: "At an office" }) },
    {
      id: "warehouse",
      name: t({ description: "Where somebody works.", message: "At a warehouse" }),
    },
    { id: "clinic", name: t({ description: "Where somebody works.", message: "At a clinic" }) },
  ];
}

/** The first months a company has, then the ones to start from. */
export function Paths({ company, paths }: { company: string; paths: readonly Path[] }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = usePathRefusals();
  const givenTo = useGivenTo();
  const ready = useReadyNames();
  const { change, pending } = useChange();
  const [pressed, setPressed] = useState<string | null>(null);

  const make = (key: string, from: Parameters<typeof makePathAction>[1]) => {
    setPressed(key);

    change(() => makePathAction(company, from), {
      onReady: ({ pathId }) => router.push(getPathPath(company, pathId)),
      refusals,
    });
  };

  const blankTitle = t({
    description: "The name a company's own first month starts with, for each new person.",
    message: "A new person’s first month",
  });

  return (
    <>
      {paths.length > 0 && (
        <ListGroup>
          {paths.map(({ givenTo: who, id, title }) => {
            const words = givenTo(who);

            return (
              <ListRowLink href={getPathPath(company, id)} key={id}>
                <ListRowIcon>
                  <CalendarDaysIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent className={words ? "py-2.5" : undefined}>
                  <ListRowTitle>{title}</ListRowTitle>
                  {words && <ListRowDescription>{words}</ListRowDescription>}
                </ListRowContent>
              </ListRowLink>
            );
          })}
        </ListGroup>
      )}
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over first months already made, to start one's own from.",
            message: "Start from",
          })}
        </PageSectionTitle>
        <ListGroup>
          {ready.map(({ id, name }) => {
            const Icon = ICONS[id];

            return (
              <ListRowButton
                aria-busy={pending && pressed === id}
                disabled={pending}
                key={id}
                onClick={() => make(id, { from: { kind: "ready", readyId: id } })}
              >
                <ListRowIcon>
                  <Icon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
              </ListRowButton>
            );
          })}
          <ListRowButton
            aria-busy={pending && pressed === "blank"}
            disabled={pending}
            onClick={() => make("blank", { from: { kind: "rows", things: [], title: blankTitle } })}
          >
            <ListRowIcon>
              <PlusIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description: "Row that starts a first month with nothing in it.",
                  message: "An empty month",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        </ListGroup>
      </PageSection>
    </>
  );
}
