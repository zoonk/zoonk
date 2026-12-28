import { type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { getUrl } from "./page-metadata";
import { type Project, type PublicPerson } from "./person";

function toPerson(person: PublicPerson): JsonLdObject {
  const work = person.roles.filter(({ kind }) => kind === "work");
  const now = work.filter(({ isCurrent }) => isCurrent);
  const schools = person.roles.filter(({ kind }) => kind === "school");

  return {
    "@id": getUrl(person, "/#person"),
    "@type": "Person",
    alumniOf: schools.map(({ place }) => ({
      "@type": "EducationalOrganization",
      name: place.name,
    })),
    description: person.line ?? undefined,
    homeLocation: person.place ? { "@type": "Place", name: person.place } : undefined,
    image: person.photo ?? undefined,
    jobTitle: now[0]?.title,
    knowsAbout: person.skills.map(({ name }) => name),
    name: person.name,
    sameAs: [...person.links],
    url: getUrl(person),
    worksFor: now.map(({ place }) => ({ "@type": "Organization", name: place.name })),
  };
}

export function getPersonJsonLd(person: PublicPerson): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    inLanguage: person.language,
    mainEntity: toPerson(person),
    url: getUrl(person),
  };
}

export function getProjectJsonLd(person: PublicPerson, project: Project): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    creator: { "@id": getUrl(person, "/#person"), "@type": "Person", name: person.name },
    description: project.about ?? project.line ?? undefined,
    image: project.imageUrl ? getUrl(person, project.imageUrl) : undefined,
    name: project.title,
    sameAs: project.url ?? undefined,
    url: getUrl(person, `/projects/${project.id}`),
  };
}
