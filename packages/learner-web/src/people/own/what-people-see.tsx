"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { Switch } from "@zoonk/ui/components/switch";
import { getLinkName } from "@zoonk/ui/patterns/person-page/social-links";
import { useExtracted } from "next-intl";
import { useBeltName } from "../person-belt";
import { usePersonTabNames } from "../use-person-tab-names";
import { useSkillDetail, useSkillName } from "../use-skill-words";
import { isEmail } from "./contact-value";
import { savePageDetailsAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { RefusedNote } from "./refused-note";
import { RowSwitch } from "./row-switch";
import { SeenButton, SeenGroup, SeenRow } from "./seen-row";
import { toAddressLabel } from "./to-web-address";
import { type RefusedRows } from "./use-refused-rows";
import { useShowPhoto } from "./use-show-photo";
import { useShowPlace } from "./use-show-place";

type Item = { detail?: string | null; id: string; isShown: boolean; title: string };

function RowsGroup({
  refused,
  rows,
  section,
  title,
}: {
  refused: RefusedRows;
  rows: readonly Item[];
  section: PageSection;
  title: string;
}) {
  return (
    rows.length > 0 && (
      <SeenGroup title={title}>
        {rows.map(({ detail, id, isShown, title: name }) => (
          <SeenRow
            detail={detail}
            isOn={isShown}
            note={refused.ids.includes(id) && <RefusedNote className="pt-1" />}
            key={id}
            title={name}
          >
            <RowSwitch
              id={id}
              isShown={isShown}
              label={name}
              marked={refused.forRow(id)}
              section={section}
            />
          </SeenRow>
        ))}
      </SeenGroup>
    )
  );
}

/** What's at the top: their photo, belt and city, and how people reach them on their own site. */
function TopGroup({
  onEdit,
  page,
  refused,
}: {
  onEdit: () => void;
  page: OwnPage;
  refused: RefusedRows;
}) {
  const t = useExtracted();
  const getBelt = useBeltName();
  const { save } = usePageSave();
  const showPhoto = useShowPhoto();
  const showPlace = useShowPlace({ marked: refused.forRow("place") });
  const photo = t({ description: "A switch over what others see.", message: "Your photo" });
  const belt = t({ description: "A switch over what others see.", message: "Your belt" });
  const city = t({ description: "A switch over what others see.", message: "Where you live" });

  // Nobody sees it anywhere else.
  const contact = page.addresses?.siteState === "ready" ? page.contact : null;

  if (page.photoState === "needsUpload" && !page.belt && !page.place && !contact) {
    return null;
  }

  return (
    <SeenGroup
      title={t({
        description: "Over the switches for what shows at the top of somebody's page.",
        message: "Beside your name",
      })}
    >
      {page.photoState !== "needsUpload" && (
        <SeenRow isOn={page.photoState === "shown"} title={photo}>
          <Switch
            aria-label={photo}
            checked={page.photoState === "shown"}
            onCheckedChange={showPhoto}
          />
        </SeenRow>
      )}
      {page.belt && (
        <SeenRow detail={getBelt(page.belt)} isOn={page.showsBelt} title={belt}>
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
        </SeenRow>
      )}
      {page.place && (
        <SeenRow
          detail={page.place}
          isOn={page.showsPlace}
          note={refused.ids.includes("place") && <RefusedNote className="pt-1" />}
          title={city}
        >
          <Switch aria-label={city} checked={page.showsPlace} onCheckedChange={showPlace} />
        </SeenRow>
      )}
      {contact && (
        <SeenButton
          detail={toAddressLabel(contact)}
          onClick={onEdit}
          title={
            isEmail(contact)
              ? t({
                  description:
                    "Over the email people write to from somebody's own site. It opens where they change it.",
                  message: "Contact email",
                })
              : t({
                  description:
                    "The field for how people reach somebody, from the button on their own site.",
                  message: "Contact",
                })
          }
        />
      )}
    </SeenGroup>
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
    <SeenGroup
      title={t({
        description: "Over the switch for whether search engines may list somebody's page.",
        message: "Who can find it",
      })}
    >
      <SeenRow isOn={page.isSearchable} title={label}>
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
      </SeenRow>
    </SeenGroup>
  );
}

/** Everything on the page, each thing with its switch. `refused`: what can't be public. */
export function WhatPeopleSee({ onEdit, refused }: { onEdit: () => void; refused: RefusedRows }) {
  const t = useExtracted();
  const { page } = useOwnPage();
  const names = usePersonTabNames();
  const getDetail = useSkillDetail();
  const getName = useSkillName();

  return (
    <>
      <SearchGroup page={page} />
      <TopGroup onEdit={onEdit} page={page} refused={refused} />
      <RowsGroup
        refused={refused}
        rows={page.experience.flatMap(({ name, roles }) =>
          roles.map(({ id, isShown, title }) => ({ detail: name, id, isShown, title })),
        )}
        section="roles"
        title={names.experience}
      />
      <RowsGroup
        refused={refused}
        rows={page.projects.map(({ id, isShown, title }) => ({ id, isShown, title }))}
        section="projects"
        title={names.projects}
      />
      <RowsGroup
        refused={refused}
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
        refused={refused}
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
        refused={refused}
        rows={page.links.map(({ id, isShown, url }) => {
          const title = getLinkName(url);
          const address = toAddressLabel(url);

          return { detail: address === title ? null : address, id, isShown, title };
        })}
        section="links"
        title={t({ description: "Over somebody's other web addresses.", message: "Links" })}
      />
    </>
  );
}
