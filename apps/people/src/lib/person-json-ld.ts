import { type PublicPerson, type PublicProject } from "@zoonk/core/people/public/contract";
import { type JsonLdObject } from "@zoonk/ui/components/json-ld";
import { getUrl } from "./page-metadata";
import { getSkillName } from "./skill-name";

function toPerson(person: PublicPerson): JsonLdObject {
  const schools = person.experience.filter(({ kind }) => kind === "school");

  const now = person.experience.filter(
    ({ kind, roles }) => kind === "work" && roles.some(({ isCurrent }) => isCurrent),
  );

  return {
    "@id": getUrl(person, "/#person"),
    "@type": "Person",
    alumniOf: schools.map(({ name }) => ({ "@type": "EducationalOrganization", name })),
    description: person.line ?? undefined,
    homeLocation: person.place ? { "@type": "Place", name: person.place } : undefined,
    image: person.photoUrl ?? undefined,
    jobTitle: now[0]?.roles.find(({ isCurrent }) => isCurrent)?.title,
    knowsAbout: person.skills.map((skill) => getSkillName({ language: person.language, skill })),
    name: person.name,
    sameAs: person.links.map(({ url }) => url),
    url: getUrl(person),
    worksFor: now.map(({ name }) => ({ "@type": "Organization", name })),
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

export function getProjectJsonLd(person: PublicPerson, project: PublicProject): JsonLdObject {
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    creator: { "@id": getUrl(person, "/#person"), "@type": "Person", name: person.name },
    description: project.about ?? project.line ?? undefined,
    image: project.imageUrl ? getUrl(person, project.imageUrl) : undefined,
    name: project.title,
    sameAs: project.link?.url,
    url: getUrl(person, `/projects/${project.id}`),
  };
}
