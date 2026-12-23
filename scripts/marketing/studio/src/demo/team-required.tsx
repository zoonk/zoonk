"use client";

import { ListGroup } from "@zoonk/learn/_components/list-group";
import {
  PageSection,
  PageSectionDetail,
  PageSectionHeader,
  PageSectionTitle,
} from "@zoonk/learn/_components/page";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import {
  CreditCardIcon,
  DownloadIcon,
  FileLockIcon,
  FishIcon,
  GiftIcon,
  MapPinIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  UploadIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { Chip, MAYA, Mark, PageHead, Row, TeamPage } from "./team-frame";

/** Mandatory training, already written: pick one, change it, or bring your own. */
export function RequiredLibrary() {
  const t = useExtracted("teamDemo");

  return (
    <TeamPage current="more" person={MAYA}>
      <PageHead
        back={t({
          description: "The page of training a law or the company makes everybody do.",
          message: "Required",
        })}
      >
        {t("Ready to give")}
      </PageHead>
      <span className="flex flex-wrap gap-2">
        <Chip icon={MapPinIcon} on>
          {t("New York")}
        </Chip>
        <Chip>{t("Brazil")}</Chip>
        <Chip>{t("All places")}</Chip>
      </span>
      <PageSection>
        <PageSectionTitle>{t("New York asks for these")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("6 lessons")} icon={ShieldCheckIcon} sub={t("Everyone, every year")}>
            {t("Harassment at work")}
          </Row>
          <Row end={t("4 lessons")} icon={StoreIcon} sub={t("Shops, every year")}>
            {t("Violence in shops")}
          </Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Most companies add these")}</PageSectionTitle>
        <ListGroup>
          <Row end={t("4 lessons")} icon={FishIcon}>
            {t("Phishing and passwords")}
          </Row>
          <Row end={t("5 lessons")} icon={FileLockIcon}>
            {t("Customers’ data")}
          </Row>
          <Row end={t("3 lessons")} icon={CreditCardIcon}>
            {t("Card payments")}
          </Row>
          <Row end={t("4 lessons")} icon={SparklesIcon}>
            {t("Using AI at work")}
          </Row>
          <Row end={t("3 lessons")} icon={GiftIcon}>
            {t("Gifts and bribes")}
          </Row>
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row icon={UploadIcon}>{t("Bring your own")}</Row>
      </ListGroup>
    </TeamPage>
  );
}

const TRAINED = { all: 148, done: 141 };

/** One requirement: each thing the law asks, and the lesson where it is. */
export function RequiredCourse() {
  const t = useExtracted("teamDemo");
  const lesson = (number: string) => t("lesson {number}", { number });

  const asks: { asks: string; where: string }[] = [
    { asks: t("What harassment is"), where: lesson("1") },
    { asks: t("Examples"), where: t("lessons 2, 3") },
    { asks: t("The laws, and what a victim can get"), where: lesson("4") },
    { asks: t("Where to complain"), where: lesson("5") },
    { asks: t("What managers must do"), where: lesson("6") },
    { asks: t("Questions to answer"), where: t("all lessons") },
    { asks: t("Your policy, in writing"), where: t("signed") },
  ];

  const lead: ReactNode = <Mark done />;

  return (
    <TeamPage current="more" person={MAYA}>
      <PageHead
        back={t({
          description: "The page of training a law or the company makes everybody do.",
          message: "Required",
        })}
        end={
          <Button size="bar" variant="outline">
            <DownloadIcon aria-hidden="true" data-icon="inline-start" />
            {t("Proof")}
          </Button>
        }
      >
        {t("Harassment at work")}
      </PageHead>
      <div className="flex flex-col gap-4">
        <BigQuantity>
          {t("{done} of {all} people", { all: String(TRAINED.all), done: String(TRAINED.done) })}
        </BigQuantity>
        <Meter className="h-2">
          <MeterFill className="bg-success" share={TRAINED.done / TRAINED.all} />
        </Meter>
      </div>
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>{t("What New York asks")}</PageSectionTitle>
          <PageSectionDetail>
            {t("{done} of {all}", { all: String(asks.length), done: String(asks.length) })}
          </PageSectionDetail>
        </PageSectionHeader>
        <ListGroup>
          {asks.map((item) => (
            <Row end={item.where} key={item.asks} lead={lead}>
              {item.asks}
            </Row>
          ))}
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row end="Labor Law 201-g" icon={ScaleIcon}>
          {t("Read the law")}
        </Row>
      </ListGroup>
    </TeamPage>
  );
}
