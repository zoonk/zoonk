"use client";

import { ListGroup, ListRowLeading } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import {
  DownloadIcon,
  FileLockIcon,
  FishIcon,
  MapPinIcon,
  ScaleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  StoreIcon,
  UploadIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { Chip, MAYA, PageHead, Row, TeamPage } from "./team-frame";
import { LawRow } from "./team-required-places";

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
          <LawRow
            card="us-harassment-new-york"
            icon={ShieldCheckIcon}
            sub={t("Everyone, every year")}
          />
          <LawRow card="us-shop-violence-new-york" icon={StoreIcon} sub={t("Shops, every year")} />
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("Most companies add these")}</PageSectionTitle>
        <ListGroup>
          <LawRow card="us-phishing-cards" icon={FishIcon} />
          <LawRow card="us-customer-data" icon={FileLockIcon} />
          <LawRow card="us-ai-at-work" icon={SparklesIcon} />
        </ListGroup>
      </PageSection>
      <ListGroup>
        <Row icon={UploadIcon}>{t("Bring your own")}</Row>
      </ListGroup>
    </TeamPage>
  );
}

const TRAINED = { all: 148, done: 141 };

/** One requirement: each thing the law asks beside the number of the lesson where it is, then the company's own part. */
export function RequiredCourse() {
  const t = useExtracted("teamDemo");

  const asks = [
    t("What harassment is"),
    t("Examples"),
    t("The laws, and what a victim can get"),
    t("Where to complain"),
    t("What managers must do"),
    t("Questions to answer"),
  ];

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
        <PageSectionTitle>
          {t({
            description:
              "Over what a law asks the company itself to do, such as writing its policy, which no course can.",
            message: "Yours to do",
          })}
        </PageSectionTitle>
        <ListGroup>
          <Row tail={<DoneMark />}>{t("Your policy, in writing")}</Row>
        </ListGroup>
      </PageSection>
      <PageSection>
        <PageSectionTitle>{t("What New York asks")}</PageSectionTitle>
        <ListGroup>
          {asks.map((ask, index) => (
            <Row
              key={ask}
              lead={
                <ListRowLeading className="text-muted-foreground font-mono text-xs">
                  {index + 1}
                </ListRowLeading>
              }
            >
              {ask}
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
