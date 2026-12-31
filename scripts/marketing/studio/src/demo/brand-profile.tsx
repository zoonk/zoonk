"use client";

import { PageTab, PageTabs } from "@zoonk/learn/_components/page-tabs";
import { ProductRows } from "@zoonk/learner-web/company/product-rows";
import { PEOPLE_GRID_CLASS, PersonCard } from "@zoonk/learner-web/people/person-card";
import { CompanyLinks, ProfileLink } from "@zoonk/learner-web/profile/profile-facts";
import { ProfileHeader } from "@zoonk/learner-web/profile/profile-header";
import { useExtracted } from "next-intl";
import { BrandScreen, CompanyMark, StepFrame } from "./brand-frame";
import { JobPosting } from "./job-posting";

const JOB_PAY = { currency: "USD", max: 78_000, min: 64_000, period: "year", words: null } as const;

export function JobOpening() {
  const t = useExtracted("brandDemo");

  return (
    <StepFrame company="company">
      <div className="flex flex-col gap-8">
        <JobPosting
          asks={[
            {
              lessons: 4,
              text: t({
                description: "Something a software company asks of whoever helps its developers.",
                message: "Read a failed purchase’s log",
              }),
            },
            {
              lessons: 3,
              text: t({
                description: "Something a software company asks of whoever helps its developers.",
                message: "Explain refunds in plain words",
              }),
            },
            {
              lessons: 0,
              text: t({
                description: "Something a software company asks of whoever helps its developers.",
                message: "Two years of helping customers",
              }),
            },
          ]}
          does={[
            t("Answer app developers"),
            t("Find out why a purchase failed"),
            t("Turn answers into docs"),
          ]}
          employment="fullTime"
          pay={JOB_PAY}
          title={t("Developer Support Engineer")}
          workMode="remote"
        />
      </div>
    </StepFrame>
  );
}

type ProfileTabName = "jobs" | "lessons" | "people" | "products";

/** A company's page on zoonk.com, from its tabs down. */
function BrandTabs({ current }: { current: ProfileTabName }) {
  const t = useExtracted("brandDemo");

  const tabs: { id: ProfileTabName; name: string }[] = [
    { id: "lessons", name: t("Lessons") },
    { id: "products", name: t("Products") },
    { id: "jobs", name: t("Jobs") },
    { id: "people", name: t("People") },
  ];

  return (
    <PageTabs label={t("Your booking app")}>
      {tabs.map(({ id, name }) => (
        <PageTab current={id === current} href="#" key={id}>
          {name}
        </PageTab>
      ))}
    </PageTabs>
  );
}

const picture = (name: string) => `/marketing/brand-products/${name}.svg`;

const LINKS = ["https://www.instagram.com/example", "https://www.youtube.com/@example"];

export function BrandProducts() {
  const t = useExtracted("brandDemo");

  return (
    <BrandScreen>
      <main className="flex flex-col gap-6 px-4 pt-5">
        <ProfileHeader
          facts={
            <>
              <ProfileLink globe href="#">
                {t({
                  description: "A made-up web address of a company's site. Keep it as it is.",
                  message: "yourbookingapp.com",
                })}
              </ProfileLink>
              <CompanyLinks links={LINKS} />
            </>
          }
          line={t("A booking page for people who work by the hour.")}
          mark={<CompanyMark className="size-13" company="booking" />}
          name={t("Your booking app")}
        />
        <BrandTabs current="products" />
        <ProductRows
          home="#"
          products={[
            {
              id: "page",
              imageUrl: picture("booking-page"),
              line: t({
                description: "What a booking app's booking page is for, on the company's page.",
                message: "Clients pick a free hour without calling",
              }),
              name: t({ description: "A booking app's product.", message: "Booking page" }),
              slug: "page",
            },
            {
              id: "reminders",
              imageUrl: picture("reminders"),
              line: t({
                description: "What a booking app's reminders are for, on the company's page.",
                message: "Fewer people forget they booked",
              }),
              name: t({ description: "A booking app's product.", message: "Reminders" }),
              slug: "reminders",
            },
            {
              id: "deposits",
              imageUrl: picture("deposits"),
              line: t({
                description: "What a booking app's deposits are for, on the company's page.",
                message: "Get paid something before the day",
              }),
              name: t({
                description: "A booking app's product: part of the price paid in advance.",
                message: "Deposits",
              }),
              slug: "deposits",
            },
          ]}
        />
      </main>
    </BrandScreen>
  );
}

export function BrandTeam() {
  const t = useExtracted("brandDemo");

  const people = [
    {
      line: t({ description: "Somebody's job at a booking app.", message: "Product designer" }),
      name: "Mira Okafor",
    },
    {
      line: t({ description: "Somebody's job at a booking app.", message: "Customer support" }),
      name: "Teo Lindgren",
    },
    {
      line: t({ description: "Somebody's job at a booking app.", message: "Software developer" }),
      name: "Ana Souza",
    },
    {
      line: t({ description: "Somebody's job at a booking app.", message: "Sales" }),
      name: "Kenji Mori",
    },
  ];

  return (
    <BrandScreen>
      <main className="flex flex-col gap-6 px-4 pt-5">
        <BrandTabs current="people" />
        <ul className={PEOPLE_GRID_CLASS}>
          {people.map(({ line, name }) => (
            <li key={name}>
              <PersonCard
                line={line}
                person={{ isVerified: false, name, photoUrl: null, username: "example" }}
              />
            </li>
          ))}
        </ul>
      </main>
    </BrandScreen>
  );
}
