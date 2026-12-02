import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { DateLeaf } from "@zoonk/ui/components/date-leaf";
import { SectionLabel, SpecimenPage } from "./specimen-page";

const DAY_ONE = "2027-11-14";
const DAY_TWO = "2027-11-21";
const MOCK = "2026-12-20";
const LONG_MONTH = "2027-09-08";
const LOCALES = ["en", "pt", "de", "ja", "ko", "pl"];

function Leaf({ caption, date }: { caption: string; date: string }) {
  return (
    <span className="flex flex-col items-center gap-1.5">
      <DateLeaf isoDate={date} locale="en" />
      <span className="text-muted-foreground text-xs">{caption}</span>
    </span>
  );
}

function Row() {
  return (
    <div className="flex items-end justify-between gap-4">
      <BigQuantity className="text-[2.75rem] leading-none">352 days left</BigQuantity>
      <span className="flex gap-2">
        <Leaf caption="Day 1" date={DAY_ONE} />
        <Leaf caption="Day 2" date={DAY_TWO} />
      </span>
    </div>
  );
}

function Page({ soon = false }: { soon?: boolean }) {
  return (
    <div className="flex items-center gap-4">
      <DateLeaf isoDate={soon ? DAY_ONE : MOCK} locale="en" size="page" soon={soon} />
      {soon ? (
        <span className="flex flex-col gap-1">
          <span className="text-headline">Tomorrow</span>
          <span className="text-muted-foreground font-mono text-xs">1:30 PM · Day 1</span>
        </span>
      ) : (
        <span className="flex flex-col gap-1">
          <BigQuantity className="text-[2.75rem] leading-none">23 days</BigQuantity>
          <span className="text-muted-foreground font-mono text-xs">Opens 1:30 PM</span>
        </span>
      )}
    </div>
  );
}

function Languages() {
  return (
    <>
      <SectionLabel>In a row</SectionLabel>
      <div className="flex flex-wrap gap-2">
        {LOCALES.map((locale) => (
          <DateLeaf isoDate={LONG_MONTH} key={locale} locale={locale} />
        ))}
      </div>
      <SectionLabel>A page&apos;s leaf</SectionLabel>
      <div className="flex flex-wrap gap-3">
        {LOCALES.map((locale) => (
          <DateLeaf isoDate={LONG_MONTH} key={locale} locale={locale} size="page" />
        ))}
      </div>
    </>
  );
}

export function DateLeafSpecimen({ state }: { state: string }) {
  return (
    <SpecimenPage>
      {state === "row" && <Row />}
      {state === "page" && <Page />}
      {state === "soon" && <Page soon />}
      {state === "languages" && <Languages />}
    </SpecimenPage>
  );
}
