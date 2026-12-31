"use client";

import { CoverShelf } from "@zoonk/learn/_components/cover";
import { CoverFaces } from "@zoonk/learn/_components/cover-faces";
import { CoverFrame } from "@zoonk/learn/_components/cover-frame";
import { ListGroup, ListRowTrailing } from "@zoonk/learn/_components/list-group";
import { FaceStack, PersonFace } from "@zoonk/learn/_components/person-face";
import {
  PictureCard,
  PictureCardAdd,
  PictureCardCount,
  PictureCardSkeleton,
  PictureCards,
} from "@zoonk/learn/_components/picture-card";
import { PictureRow } from "@zoonk/learn/_components/picture-row";
import { ProgressRing } from "@zoonk/learn/_components/progress-ring";
import { LearnProvider } from "@zoonk/learn/learn-provider";
import { type StickerName, getSticker } from "@zoonk/learn/stickers/stickers";
import { Button } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { SparklesIcon } from "lucide-react";
import { ADAPTERS } from "../../design/moments/celebration-specimens";
import { JOINERS, PEOPLE } from "./people-fixtures";
import { SectionLabel } from "./specimen-page";

const OPEN = { href: "#card" } as const;

const BY_CLAUDE = (
  <>
    <SparklesIcon aria-hidden="true" className="size-3.5" />
    Claude wrote it
  </>
);

/** What waits for someone: a face, then stickers. */
function Waiting() {
  const [carla] = PEOPLE;

  return (
    <>
      <PictureCard
        art={carla && <PersonFace isNamed person={carla} size="88cqw" />}
        open={OPEN}
        title="Carla can’t read your policy"
      />
      <PictureCard open={OPEN} picture={getSticker("delivery truck")} title="When a delivery moves">
        {BY_CLAUDE}
      </PictureCard>
      <PictureCard
        open={OPEN}
        picture={getSticker("toolbox")}
        title="Is “Safe lifting” still right?"
      />
      <PictureCard
        open={OPEN}
        picture={getSticker("credit card")}
        title="“Customers’ data” needs your rules"
      />
    </>
  );
}

function States() {
  return (
    <>
      <PictureCard open={OPEN} picture={getSticker("speech bubble")} title="Ready" />
      <PictureCard open={OPEN} picture={getSticker("clock")} state="waiting" title="Not ready" />
      <PictureCard picture={getSticker("crate")} state="making" title="Being made" />
      <PictureCard open={OPEN} picture={getSticker("clock")} state="known" title="Already known" />
      <PictureCard open={OPEN} picture={getSticker("receipt")} state="done" title="Done">
        October 3
      </PictureCard>
      <PictureCard
        mark={<PictureCardCount count={3} label="3 new" />}
        open={OPEN}
        picture={getSticker("envelope")}
        title="Messages"
      />
      <PictureCard
        mark={<ListRowTrailing>9:40</ListRowTrailing>}
        open={OPEN}
        picture={getSticker("flask")}
        title="Science"
      />
      <PictureCard
        art={<PersonFace isNamed person={{ id: 4, name: "Diane Moss" }} size="88cqw" />}
        ground="conversation"
        open={OPEN}
        title="The sofa arrived torn"
      />
      <PictureCard
        art={<FaceStack isNamed most={3} people={PEOPLE.slice(0, 3)} size="38cqw" />}
        open={OPEN}
        title="Support"
      />
      <PictureCard
        art={
          <ProgressRing className="size-full" share={0.8}>
            <span className="text-[22cqw] font-semibold">6A</span>
          </ProgressRing>
        }
        open={OPEN}
        title="Who’s here"
      />
      <PictureCard open={OPEN} title="No picture yet" />
      <PictureCardSkeleton />
      <PictureCardAdd open={OPEN}>Add</PictureCardAdd>
    </>
  );
}

const DOORS: readonly StickerName[] = [
  "notice board",
  "exam paper",
  "calendar",
  "open book",
  "id badge",
  "envelope",
  "certificate",
];

const GERMAN: readonly { sticker: StickerName; title: string }[] = [
  { sticker: "contract", title: "Datenschutzgrundverordnungsunterweisung" },
  { sticker: "shield", title: "Verhalten bei Sicherheitsvorfällen im Kundengespräch" },
  { sticker: "key", title: "Schlüssel" },
];

function German({ isDone = false }: { isDone?: boolean }) {
  return GERMAN.map(({ sticker, title }) => (
    <PictureCard
      key={title}
      mark={<ListRowTrailing>31. Dez.</ListRowTrailing>}
      open={OPEN}
      picture={getSticker(sticker)}
      state={isDone ? "done" : "ready"}
      title={title}
    >
      Von Maximiliane geschrieben
    </PictureCard>
  ));
}

function Specimen({ state }: { state: string }) {
  switch (state) {
    case "cover":
      return (
        <CoverShelf>
          <CoverFrame
            line="tessa@finchhome.com and bruno@finchhome.com"
            subject={{
              drawing: <CoverFaces people={JOINERS} />,
              ground: { company: "#1f6b52" },
              kind: "drawing",
            }}
            title="Tessa and Bruno want to join"
          >
            <Button size="lg" variant="outline">
              One by one
            </Button>
            <Button size="lg">Let both in</Button>
          </CoverFrame>
          <PictureCards fill>
            <Waiting />
          </PictureCards>
        </CoverShelf>
      );
    case "few":
      return (
        <div className="flex flex-col gap-8">
          <PictureCards>
            <Two />
          </PictureCards>
          <PictureCards fill>
            <Two />
          </PictureCards>
        </div>
      );
    case "german":
      return (
        <div className="flex flex-col gap-8" lang="de">
          <PictureCards>
            <German />
          </PictureCards>
          <CoverShelf>
            <PictureCards>
              <German />
              <German isDone />
            </PictureCards>
          </CoverShelf>
        </div>
      );
    case "seven":
      return (
        <PictureCards fill>
          {DOORS.map((name) => (
            <PictureCard key={name} open={OPEN} picture={getSticker(name)} title={name} />
          ))}
        </PictureCards>
      );
    case "shelf":
      return (
        <CoverShelf>
          <PictureCards>
            <States />
          </PictureCards>
        </CoverShelf>
      );
    default:
      return (
        <PictureCards>
          <States />
        </PictureCards>
      );
  }
}

function Two() {
  return (
    <>
      <PictureCard open={OPEN} picture={getSticker("speech bubble")} title="Answer first" />
      <PictureCard open={OPEN} picture={getSticker("clock")} title="When you don’t know" />
    </>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  return (
    <LearnProvider adapters={ADAPTERS}>
      <div className={cn("px-(--page-gutter) py-6", FRAME_GUTTER_CLASS)}>{children}</div>
    </LearnProvider>
  );
}

export function PictureCardSpecimen({ state }: { state: string }) {
  return (
    <Frame>
      <Specimen state={state} />
    </Frame>
  );
}

export function PictureRowSpecimen({ state }: { state: string }) {
  const [carla] = PEOPLE;

  return (
    <Frame>
      <div className="max-w-column flex flex-col gap-4">
        <SectionLabel>{state === "german" ? "Lange Wörter" : "What waits for you"}</SectionLabel>
        <ListGroup lang={state === "german" ? "de" : undefined}>
          {state === "german" ? (
            GERMAN.map(({ sticker, title }) => (
              <PictureRow key={title} open={OPEN} picture={getSticker(sticker)} title={title}>
                31. Dezember
              </PictureRow>
            ))
          ) : (
            <>
              <PictureRow
                art={carla && <PersonFace isNamed person={carla} size="100cqw" />}
                open={OPEN}
                title="Carla can’t read your policy"
              />
              <PictureRow
                open={OPEN}
                picture={getSticker("delivery truck")}
                title="When a delivery moves"
              >
                2 lessons
              </PictureRow>
              <PictureRow drawn open={OPEN} picture={getSticker("box")} title="Not ready" />
              <PictureRow done open={OPEN} picture={getSticker("receipt")} title="Done" />
              <PictureRow picture={getSticker("key")} title="Nothing to open" />
            </>
          )}
        </ListGroup>
      </div>
    </Frame>
  );
}
