import { describe, expect, it } from "vitest";
import { type PublicPerson } from "./person";
import { listTabs } from "./tabs";

const NOBODY: PublicPerson = {
  contact: null,
  host: "ana.zoonk.me",
  interests: [],
  isSearchable: true,
  language: "en",
  line: null,
  links: [],
  name: "Ana",
  photo: null,
  place: null,
  projects: [],
  roles: [],
  skills: [],
};

const interests = [{ id: "1", kind: "read", line: null, title: "Dune" }] as const;

const projects = [
  { about: null, id: "1", imageUrl: null, line: null, title: "A boat", url: null },
] as const;

describe(listTabs, () => {
  it("opens on the first tab with something in it and leaves out the empty ones", () => {
    expect(listTabs({ ...NOBODY, interests, projects })).toStrictEqual([
      { href: "/", name: "projects" },
      { href: "/interests", name: "interests" },
    ]);
  });

  it("has none for a page with only a name", () => {
    expect(listTabs(NOBODY)).toStrictEqual([]);
  });
});
