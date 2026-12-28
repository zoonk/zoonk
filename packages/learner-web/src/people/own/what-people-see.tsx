"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type PageSection } from "@zoonk/core/people/profile/inputs";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSectionTitle, PageSection as Section } from "@zoonk/learn/_components/page";
import { Switch } from "@zoonk/ui/components/switch";
import { cn } from "@zoonk/ui/lib/utils";
import { getLinkName } from "@zoonk/ui/patterns/person-page/social-links";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { useBeltName } from "../person-belt";
import { usePersonTabNames } from "../use-person-tab-names";
import { useSkillDetail, useSkillName } from "../use-skill-words";
import { savePageDetailsAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { RefusedNote } from "./refused-note";
import { RowSwitch } from "./row-switch";
import { useShowPhoto } from "./use-show-photo";

/** Whole words, with where it was under them, however long either is. */
function Row({
  children,
  detail,
  isOn,
  isRefused = false,
  title,
}: {
  children: React.ReactNode;
  detail?: string | null;
  isOn: boolean;
  /** Its words can't be public, so it's changed or switched off. */
  isRefused?: boolean;
  title: string;
}) {
  return (
    <ListRow className="items-center">
      <ListRowContent>
        <ListRowTitle className={cn("wrap-anywhere", !isOn && "text-muted-foreground")}>
          {title}
        </ListRowTitle>
        {detail && <ListRowDescription className="wrap-anywhere">{detail}</ListRowDescription>}
        {isRefused && <RefusedNote className="pt-1" />}
      </ListRowContent>
      {children}
    </ListRow>
  );
}

function Group({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <Section className="gap-1">
      <PageSectionTitle>{title}</PageSectionTitle>
      <ListGroup>{children}</ListGroup>
    </Section>
  );
}

type Item = { detail?: string | null; id: string; isShown: boolean; title: string };

function RowsGroup({
  refusedIds,
  rows,
  section,
  title,
}: {
  refusedIds: readonly string[];
  rows: readonly Item[];
  section: PageSection;
  title: string;
}) {
  return (
    rows.length > 0 && (
      <Group title={title}>
        {rows.map(({ detail, id, isShown, title: name }) => (
          <Row
            detail={detail}
            isOn={isShown}
            isRefused={isShown && refusedIds.includes(id)}
            key={id}
            title={name}
          >
            <RowSwitch id={id} isShown={isShown} label={name} section={section} />
          </Row>
        ))}
      </Group>
    )
  );
}

/** What's at the top: their photo, belt and city, and whether a search engine may list it all. */
function TopGroup({ page, refusedIds }: { page: OwnPage; refusedIds: readonly string[] }) {
  const t = useExtracted();
  const getBelt = useBeltName();
  const { save } = usePageSave();
  const showPhoto = useShowPhoto();
  // Taking the city off erases it, so what it said stays here for whoever changes their mind.
  const [keptPlace, setKeptPlace] = useState(page.place);
  const place = page.place ?? keptPlace;

  const photo = t({ description: "A switch over what others see.", message: "Your photo" });
  const belt = t({ description: "A switch over what others see.", message: "Your belt" });
  const city = t({ description: "A switch over what others see.", message: "Where you live" });

  if (page.photoState === "needsUpload" && !page.belt && !place) {
    return null;
  }

  return (
    <Group
      title={t({
        description: "Over the switches for what shows at the top of somebody's page.",
        message: "Beside your name",
      })}
    >
      {page.photoState !== "needsUpload" && (
        <Row isOn={page.photoState === "shown"} title={photo}>
          <Switch
            aria-label={photo}
            checked={page.photoState === "shown"}
            onCheckedChange={showPhoto}
          />
        </Row>
      )}
      {page.belt && (
        <Row detail={getBelt(page.belt)} isOn={page.showsBelt} title={belt}>
          <Switch
            aria-label={belt}
            checked={page.showsBelt}
            onCheckedChange={(showsBelt) =>
              save({
                action: () => savePageDetailsAction({ showsBelt }),
                edit: (current) => ({ ...current, showsBelt }),
              })
            }
          />
        </Row>
      )}
      {place && (
        <Row
          detail={place}
          isOn={page.place !== null}
          isRefused={page.place !== null && refusedIds.includes("place")}
          title={city}
        >
          <Switch
            aria-label={city}
            checked={page.place !== null}
            onCheckedChange={(isShown) => {
              setKeptPlace(place);

              save({
                action: () => savePageDetailsAction({ place: isShown ? place : "" }),
                edit: (current) => ({ ...current, place: isShown ? place : null }),
              });
            }}
          />
        </Row>
      )}
    </Group>
  );
}

function SearchGroup({ page }: { page: OwnPage }) {
  const t = useExtracted();
  const { save } = usePageSave();

  const label = t({
    description: "A switch: whether Google and other search engines may list somebody's page.",
    message: "On Google and other searches",
  });

  return (
    <Group
      title={t({
        description: "Over the switch for whether search engines may list somebody's page.",
        message: "Who can find it",
      })}
    >
      <Row isOn={page.isSearchable} title={label}>
        <Switch
          aria-label={label}
          checked={page.isSearchable}
          onCheckedChange={(isSearchable) =>
            save({
              action: () => savePageDetailsAction({ isSearchable }),
              edit: (current) => ({ ...current, isSearchable }),
            })
          }
        />
      </Row>
    </Group>
  );
}

/** Everything on the page, each thing with its switch. `refusedIds`: what kept it from going public. */
export function WhatPeopleSee({ refusedIds }: { refusedIds: readonly string[] }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const names = usePersonTabNames();
  const getDetail = useSkillDetail();
  const getName = useSkillName();

  return (
    <>
      <RowsGroup
        refusedIds={refusedIds}
        rows={page.experience.flatMap(({ name, roles }) =>
          roles.map(({ id, isShown, title }) => ({ detail: name, id, isShown, title })),
        )}
        section="roles"
        title={names.experience}
      />
      <RowsGroup
        refusedIds={refusedIds}
        rows={page.projects.map(({ id, isShown, title }) => ({ id, isShown, title }))}
        section="projects"
        title={names.projects}
      />
      <RowsGroup
        refusedIds={refusedIds}
        rows={page.skills.map((skill) => ({
          detail: getDetail(skill),
          id: skill.id,
          isShown: skill.isShown,
          title: getName(skill),
        }))}
        section="skills"
        title={names.skills}
      />
      <RowsGroup
        refusedIds={refusedIds}
        rows={page.interests.map(({ id, isShown, line, title }) => ({
          detail: line,
          id,
          isShown,
          title,
        }))}
        section="interests"
        title={names.interests}
      />
      <RowsGroup
        refusedIds={refusedIds}
        rows={page.links.map((link) => ({
          id: link.id,
          isShown: link.isShown,
          title: getLinkName(link.url),
        }))}
        section="links"
        title={t({ description: "Over somebody's other web addresses.", message: "Links" })}
      />
      <TopGroup page={page} refusedIds={refusedIds} />
      <SearchGroup page={page} />
    </>
  );
}
