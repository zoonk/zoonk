import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { type PageSection } from "@zoonk/core/people/profile/inputs";
import { type PageEdit } from "./own-page-context";

type Row = { id: string };

/** Changes one row wherever it is on the page; `null` takes it off. */
function editRows<Item extends Row>(
  rows: Item[],
  { change, id }: { change: ((row: Item) => Item) | null; id: string },
): Item[] {
  return change
    ? rows.map((row) => (row.id === id ? change(row) : row))
    : rows.filter((row) => row.id !== id);
}

function editPlaces(
  places: OwnPage["experience"],
  edit: (roles: OwnPage["experience"][number]["roles"]) => OwnPage["experience"][number]["roles"],
): OwnPage["experience"] {
  return places
    .map((place) => ({ ...place, roles: edit(place.roles) }))
    .filter(({ roles }) => roles.length > 0);
}

export function showRow({
  id,
  isShown,
  section,
}: {
  id: string;
  isShown: boolean;
  section: PageSection;
}): PageEdit {
  return (page) => {
    switch (section) {
      case "roles":
        return {
          ...page,
          experience: editPlaces(page.experience, (roles) =>
            editRows(roles, { change: (role) => ({ ...role, isShown }), id }),
          ),
        };
      case "interests":
        return {
          ...page,
          interests: editRows(page.interests, { change: (row) => ({ ...row, isShown }), id }),
        };
      case "links":
        return {
          ...page,
          links: editRows(page.links, { change: (row) => ({ ...row, isShown }), id }),
        };
      case "projects":
        return {
          ...page,
          projects: editRows(page.projects, { change: (row) => ({ ...row, isShown }), id }),
        };
      case "skills":
        return {
          ...page,
          skills: editRows(page.skills, { change: (row) => ({ ...row, isShown }), id }),
        };
      default:
        return section satisfies never;
    }
  };
}

export type SortedSection = "interests" | "projects" | "skills";

function sortRows<Item extends Row>(rows: Item[], ids: readonly string[]): Item[] {
  const places = new Map(ids.map((id, index) => [id, index]));

  return rows.toSorted(
    (one, other) => (places.get(one.id) ?? ids.length) - (places.get(other.id) ?? ids.length),
  );
}

export function sortSection({
  ids,
  section,
}: {
  ids: readonly string[];
  section: SortedSection;
}): PageEdit {
  return (page) => ({
    ...page,
    interests: section === "interests" ? sortRows(page.interests, ids) : page.interests,
    projects: section === "projects" ? sortRows(page.projects, ids) : page.projects,
    skills: section === "skills" ? sortRows(page.skills, ids) : page.skills,
  });
}
