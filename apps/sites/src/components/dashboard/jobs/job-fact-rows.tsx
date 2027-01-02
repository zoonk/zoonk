"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { JobPay, useEmploymentNames, useWorkModeNames } from "@zoonk/learner-web/company/job-facts";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChoiceFactRow, FactRow, TextFactRow } from "./fact-row";
import { type JobWords, cleanJob } from "./job-words";
import { PayFields } from "./pay-fields";
import { isApplyAddress, toShownAddress } from "./web-address";

const TITLE_FIELD = { maxLength: 160 };
const PLACE_FIELD = { maxLength: 120 };

const ADDRESS_FIELD = {
  autoCapitalize: "none",
  inputMode: "url",
  maxLength: 2000,
  placeholder: "example.com/careers/designer",
  spellCheck: false,
} as const;

type RowsProps = {
  edit: (change: Partial<JobWords>) => void;
  /** What a teammate changed in these fields meanwhile. */
  noteOf: (...fields: (keyof JobWords)[]) => React.ReactNode;
  /** Whether a row is a field yet, and what makes it one. */
  toRow: (key: string) => { isOpen: boolean; onOpen: () => void };
  words: JobWords;
};

function PayRow({ edit, noteOf, toRow, words }: RowsProps) {
  const t = useExtracted();
  const { payCurrency, payMax, payMin, payPeriod } = cleanJob(words);

  const pay = {
    currency: payCurrency,
    max: payMax,
    min: payMin,
    period: payPeriod,
    words: words.pay,
  };

  return (
    <FactRow
      {...toRow("pay")}
      add={t({ description: "Adds what a job pays.", message: "Add the pay" })}
      name={t({ description: "[job-pay] What a job pays.", message: "Pay" })}
      note={noteOf("pay", "payCurrency", "payMax", "payMin", "payPeriod")}
      value={(pay.min !== null || pay.words !== null) && <JobPay pay={pay} />}
    >
      <PayFields edit={edit} words={words} />
    </FactRow>
  );
}

function ClosesOnRow({ edit, noteOf, toRow, words: { closesOn } }: RowsProps) {
  const t = useExtracted();
  const formatDay = useFormatIsoDate();
  const name = t("Last day to apply");

  return (
    <FactRow
      {...toRow("closesOn")}
      add={t("Add a date")}
      name={name}
      note={noteOf("closesOn")}
      value={closesOn && formatDay(closesOn)}
    >
      <Input
        aria-label={name}
        className="w-44"
        onChange={(event) => edit({ closesOn: event.target.value || null })}
        type="date"
        value={closesOn ?? ""}
      />
    </FactRow>
  );
}

function ChoiceRows({ edit, noteOf, toRow, words }: RowsProps) {
  const t = useExtracted();
  const employments = useEmploymentNames();
  const workModes = useWorkModeNames();

  const add = t({ description: "Adds a job's hours or where it's done from.", message: "Choose" });

  return (
    <>
      <ChoiceFactRow
        {...toRow("workMode")}
        add={add}
        name={t({
          description: "Whether a job is at the company's place, from home or both.",
          message: "On site or remote",
        })}
        names={workModes}
        note={noteOf("workMode")}
        onPick={(workMode) => edit({ workMode })}
        value={words.workMode}
      />
      <ChoiceFactRow
        {...toRow("employment")}
        add={add}
        name={t({
          description: "[working-hours] Whether a job is full time or part time.",
          message: "Hours",
        })}
        names={employments}
        note={noteOf("employment")}
        onPick={(employment) => edit({ employment })}
        value={words.employment}
      />
    </>
  );
}

/** What a job says in one line each, over its posting. */
export function JobFactRows({
  asked,
  ids,
  isNew,
  ...props
}: Omit<RowsProps, "toRow"> & {
  /** They pressed to add it, so what it can't do without says so while it's missing. */
  asked: boolean;
  ids: Record<"applyUrl" | "title", string>;
  /** Opens what a job can't do without. */
  isNew: boolean;
}) {
  const t = useExtracted();
  const { edit, noteOf, words } = props;
  /** Nobody is told an address is wrong while they type it. */
  const [left, setLeft] = useState(false);
  const isAsked = asked || (left && words.applyUrl.trim() !== "");

  const [open, setOpen] = useState<ReadonlySet<string>>(
    () => new Set(isNew ? ["title", "applyUrl"] : []),
  );

  const toRow = (key: string) => ({
    isOpen: open.has(key),
    onOpen: () => setOpen((current) => new Set([...current, key])),
  });

  return (
    <ListGroup>
      <TextFactRow
        {...toRow("title")}
        add={t("Add a title")}
        field={{ ...TITLE_FIELD, id: ids.title }}
        name={t({
          description: "[opening] The name of a job a company hires for, such as “Designer”.",
          message: "Job title",
        })}
        note={noteOf("title")}
        onChange={(title) => edit({ title })}
        problem={asked && words.title.trim() === "" && t("Give the job a title.")}
        value={words.title}
      />
      <TextFactRow
        {...toRow("place")}
        add={t("Add a place")}
        field={PLACE_FIELD}
        name={t({ description: "Where a job is, such as a city.", message: "Place" })}
        note={noteOf("place")}
        onChange={(place) => edit({ place })}
        value={words.place ?? ""}
      />
      <TextFactRow
        {...toRow("team")}
        add={t({
          description: "Adds the team a job is in, such as Support.",
          message: "Add a team",
        })}
        field={PLACE_FIELD}
        name={t({ description: "The team a job is in, such as Support.", message: "Team" })}
        note={noteOf("team")}
        onChange={(team) => edit({ team })}
        value={words.team ?? ""}
      />
      <ChoiceRows {...props} toRow={toRow} />
      <PayRow {...props} toRow={toRow} />
      <ClosesOnRow {...props} toRow={toRow} />
      <TextFactRow
        {...toRow("applyUrl")}
        add={t("Add an address")}
        field={{ ...ADDRESS_FIELD, id: ids.applyUrl, onBlur: () => setLeft(true) }}
        name={t("Where people apply")}
        note={noteOf("applyUrl")}
        onChange={(applyUrl) => edit({ applyUrl })}
        problem={
          isAsked &&
          !isApplyAddress(words.applyUrl) &&
          t({
            description:
              "Under the field for the web address where people apply for a job, when it's empty or isn't one. The example stays as it is.",
            message: "Add a web address, such as example.com/careers.",
          })
        }
        shown={toShownAddress(words.applyUrl)}
        value={words.applyUrl}
      />
    </ListGroup>
  );
}
