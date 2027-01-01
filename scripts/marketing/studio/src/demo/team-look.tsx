"use client";

import { DemoLearnProvider } from "@/components/demo/demo-learn-provider";
import { DayAhead, DayCount, DayThing, DaysAhead } from "@/components/look/days-ahead";
import { DocumentPage } from "@/components/look/document-page";
import { MonthPlus } from "@/components/look/month-plus";
import { MonthFlag, MonthRoad, MonthStop } from "@/components/look/month-road";
import { NeedField } from "@/components/look/need-field";
import { SettleCard } from "@/components/look/settle-card";
import { HeadCount, HeadLine, ThingHead } from "@/components/look/thing-head";
import { FINCH_GROUND } from "@/components/scene/finch-team";
import { PeopleMeter } from "@zoonk/learn/_components/people-meter";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { getSticker } from "@zoonk/learn/stickers/stickers";
import { Button } from "@zoonk/ui/components/button";
import { FRAME_GUTTER_CLASS } from "@zoonk/ui/components/frame-gutter-class";
import { cn } from "@zoonk/ui/lib/utils";
import { FileTextIcon } from "lucide-react";
import { LookPeople } from "./team-look-people";
import { LookPractice } from "./team-look-practice";
import { LookSection } from "./team-look-section";

const OPEN = { href: "#thing" };
const FACE = { day: 48, settle: 56 };
const CARLA = { id: "carla", name: "Carla Nunes" };
const HUGO = { id: "hugo", name: "Hugo Prado" };
const NINA = { id: "nina", name: "Nina Park" };
const LEO = { id: "leo", name: "Leo Martins" };
const FILES = ".pdf,.docx,.pptx,image/*";
const DE_TITLE = "Unterweisung zum Datenschutz am Arbeitsplatz";

const ignore = () => {
  /* Nothing is sent. */
};

function Days() {
  return (
    <LookSection title="The days ahead">
      <DaysAhead>
        <DayAhead day="Today" isToday>
          <DayCount count="9">of 14 learned this week</DayCount>
        </DayAhead>
        <DayAhead day="Wed">
          <DayThing open={OPEN} picture={getSticker("receipt")} title="Refunds after 30 days">
            <PeopleMeter done={1} total={6} underWay={2} />
          </DayThing>
        </DayAhead>
        <DayAhead day="Thu">
          <DayThing
            art={<PersonFace isNamed person={HUGO} size={FACE.day} />}
            open={OPEN}
            title="Hugo starts"
          />
        </DayAhead>
        <DayAhead day="Mon">
          <DayThing open={OPEN} picture={getSticker("headphones")} title="How we answer customers">
            <PeopleMeter done={4} total={6} />
          </DayThing>
          <DayThing open={OPEN} picture={null} title={DE_TITLE}>
            <PeopleMeter done={22} total={60} />
          </DayThing>
        </DayAhead>
        <DayAhead day="Jan 7">
          <DayThing
            open={OPEN}
            picture={getSticker("balance scale")}
            title="Sexual harassment at work"
          >
            <PeopleMeter done={5} total={13} />
          </DayThing>
        </DayAhead>
      </DaysAhead>
      <DaysAhead>
        <DayAhead day="Today" isToday />
        <DayAhead day="Fri">
          <DayThing open={OPEN} picture={getSticker("toolbox")} title="Safe lifting">
            <PeopleMeter done={0} total={3} />
          </DayThing>
        </DayAhead>
      </DaysAhead>
    </LookSection>
  );
}

function Fields() {
  return (
    <LookSection title="The field">
      <NeedField
        accept={FILES}
        action={ignore}
        id="courses-need"
        label="Our team needs"
        placeholder="to handle refunds after 30 days…"
      />
      <NeedField
        action={ignore}
        id="practice-need"
        label="Our team should be ready for"
        placeholder="a refund after 45 days…"
        shortLabel="Ready for"
      />
      <NeedField
        accept={FILES}
        action={ignore}
        className="mx-auto w-full max-w-3xl"
        id="first-need"
        label="What does your team need?"
        placeholder="to calm an angry customer…"
        size="large"
      />
    </LookSection>
  );
}

function Settle() {
  return (
    <LookSection title="What a person has to settle">
      <SettleCard
        amount="About $0.06"
        picture={<PersonFace isNamed person={CARLA} size={FACE.settle} />}
        title="Carla reads Spanish. Your policy is in English."
      >
        <Button size="lg">Write it in Spanish</Button>
      </SettleCard>
      <SettleCard
        line={
          <>
            <a href="#page">Page 4</a> of your guide. No lesson says it.
          </>
        }
        picture={<DocumentPage label="Page 4 of Packing guide.pdf" open={OPEN} page={4} />}
        title="“Two people carry anything over 50 pounds.”"
      >
        <Button size="lg" variant="outline">
          Leave it out
        </Button>
        <Button size="lg">Add it to “Corners first”</Button>
      </SettleCard>
      <SettleCard asks title="Who unpacks it at the customer’s home?">
        <Button size="lg" variant="outline">
          We do
        </Button>
        <Button size="lg" variant="outline">
          The customer
        </Button>
        <Button size="lg" variant="outline">
          Something else
        </Button>
      </SettleCard>
      <SettleCard
        amount="Etwa 0,06 €"
        picture={<PersonFace isNamed person={CARLA} size={FACE.settle} />}
        title="Carla liest Spanisch. Eure Datenschutzrichtlinie ist auf Deutsch."
      >
        <Button size="lg" variant="outline">
          Später entscheiden
        </Button>
        <Button size="lg">Auf Spanisch schreiben</Button>
      </SettleCard>
    </LookSection>
  );
}

function Months() {
  return (
    <LookSection title="A first month">
      <MonthRoad>
        <MonthStop day="Mon" picture={getSticker("key")} state="done" title="Get your keys" />
        <MonthStop
          day="Mon"
          open={OPEN}
          picture={getSticker("headphones")}
          state="done"
          title="How we answer customers"
        />
        <MonthStop
          art={<PersonFace isNamed person={NINA} size="72%" />}
          day="Tue"
          state="done"
          title="Coffee with Nina"
        />
        <MonthStop
          day="Thu"
          open={OPEN}
          picture={getSticker("speech bubble")}
          state="next"
          title="Read ten chats"
        />
        <MonthStop
          art={<PersonFace isNamed person={LEO} size="72%" />}
          day="Fri"
          title="Talk with Leo"
        />
        <MonthStop
          day="Jan 5"
          open={OPEN}
          picture={getSticker("receipt")}
          title="Refunds after 30 days"
        />
        <MonthFlag day="Jan 14" title="Your first month" />
      </MonthRoad>
      <MonthRoad>
        <MonthStop
          picture={getSticker("key")}
          plus={<MonthPlus label="Add a stop after “Get your keys”" open={OPEN} />}
          title="Get your keys"
        />
        <MonthStop
          picture={null}
          plus={<MonthPlus label={`Add a stop after “${DE_TITLE}”`} open={OPEN} />}
          title={DE_TITLE}
        />
        <MonthFlag title="Der erste Monat" />
      </MonthRoad>
    </LookSection>
  );
}

function Heads() {
  return (
    <LookSection title="A page’s head">
      <ThingHead
        ground={FINCH_GROUND}
        picture={getSticker("headphones")}
        title="How we answer customers"
      >
        <HeadCount by="Monday" done={4} open={OPEN} total={6} />
      </ThingHead>
      <ThingHead picture={getSticker("balance scale")} title="Sexual harassment at work">
        <HeadCount by="January 7" done={5} total={13} />
      </ThingHead>
      <ThingHead ground={FINCH_GROUND} isDraft picture={getSticker("box")} title={DE_TITLE}>
        <HeadLine>
          <FileTextIcon aria-hidden="true" />
          From Packing guide.pdf
        </HeadLine>
      </ThingHead>
      <ThingHead ground={FINCH_GROUND} picture={null} title="Closing the shop">
        <HeadCount done={0} total={60} />
      </ThingHead>
    </LookSection>
  );
}

/** Every piece in `apps/teams/src/components/look`, in each state it draws. */
export function TeamLook() {
  return (
    <DemoLearnProvider>
      <main className={cn("flex flex-col gap-10 px-(--page-gutter) py-8", FRAME_GUTTER_CLASS)}>
        <Heads />
        <Days />
        <Fields />
        <Settle />
        <Months />
        <LookPeople />
        <LookPractice />
      </main>
    </DemoLearnProvider>
  );
}
