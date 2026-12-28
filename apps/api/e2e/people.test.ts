import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { ownDomainSchema } from "@zoonk/core/people/addresses/own-domain-contract";
import { ownPageChangeSchema, ownPageSchema } from "@zoonk/core/people/profile/contract";
import { publicPersonSchema, publicProjectSchema } from "@zoonk/core/people/public/contract";
import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { personFixture } from "@zoonk/testing/fixtures/people";
import {
  followedPeopleSchema,
  peopleSchema,
  personTieSchema,
} from "../src/lib/openapi/schemas/people";
import { createBearerLearner } from "./helpers/bearer";
import { readBody } from "./helpers/response";

const baseURL = process.env.E2E_BASE_URL ?? "";

const ROLE = {
  isCurrent: true,
  kind: "work",
  placeName: "Real Hospital Português",
  started: { year: 2022 },
  title: "Nursing technician",
};

test("somebody fills their own page, and nobody else reads it while it's private", async () => {
  const { api, userId } = await createBearerLearner({ baseURL, prefix: "own-page" });
  const visitor = await request.newContext({ baseURL });
  const username = `own_${randomUUID().slice(0, 8)}`;
  await db.update(tables.users).set({ username }).where(eq(tables.users.id, userId));
  const [roleId, projectId] = [randomUUID(), randomUUID()];

  const refused = await Promise.all([
    visitor.get("/v1/me/page"),
    visitor.post("/v1/me/page/roles", { data: { ...ROLE, id: roleId } }),
    visitor.get("/v1/me/people"),
  ]);

  expect(refused.map((response) => response.status())).toStrictEqual([401, 401, 401]);

  await api.post("/v1/me/page/roles", { data: { ...ROLE, id: roleId } });

  await readBody({
    response: await api.post("/v1/me/page/projects", {
      data: { id: projectId, roleId, title: "A ward guide" },
    }),
    schema: ownPageChangeSchema,
  });

  const hidden = await readBody({
    response: await api.put("/v1/me/page/visibility", {
      data: { id: projectId, isShown: false, section: "projects" },
    }),
    schema: ownPageChangeSchema,
  });

  expect(hidden).toMatchObject({ changed: true, id: projectId });

  await api.patch("/v1/me/page", { data: { line: "I like explaining hard things simply." } });

  const page = await readBody({ response: await api.get("/v1/me/page"), schema: ownPageSchema });

  expect(page).toMatchObject({
    experience: [{ roles: [{ id: roleId, isShown: true, title: ROLE.title }] }],
    line: "I like explaining hard things simply.",
    projects: [{ id: projectId, isShown: false, roleId }],
    state: "private",
    username,
  });

  const impossible = await api.put(`/v1/me/page/roles/${roleId}`, {
    data: { ...ROLE, ended: { year: 2020 }, isCurrent: false },
  });

  expect(impossible.status()).toBe(400);

  const missing = await Promise.all([
    visitor.get(`/v1/people/${username}`),
    visitor.get(`/v1/people/${username}/projects/${projectId}`),
    api.get("/v1/me/page/share"),
  ]);

  expect(missing.map((response) => response.status())).toStrictEqual([404, 404, 404]);

  const domain = await readBody({
    response: await api.get("/v1/me/page/domain"),
    schema: ownDomainSchema,
  });

  expect(domain.domain).toBeNull();
  expect(domain.manageUrl).toMatch(/\/page\/domain$/u);

  expect((await visitor.get("/v1/me/page/domain")).status()).toBe(401);

  await Promise.all([api.dispose(), visitor.dispose()]);
});

test("a public page is found, followed and gone for whoever it blocked", async () => {
  const { api, userId } = await createBearerLearner({ baseURL, prefix: "people-reader" });
  const visitor = await request.newContext({ baseURL });
  const key = randomUUID().slice(0, 8);
  const person = await personFixture({ name: `João ${key}` });
  const path = `/v1/people/${person.username}`;
  const [shownId, hiddenId] = [randomUUID(), randomUUID()];

  await db.insert(tables.projects).values([
    { id: shownId, isShown: true, position: 0, title: "A night shift", userId: person.id },
    { id: hiddenId, isShown: false, position: 1, title: "Work they hid", userId: person.id },
  ]);

  const responses = await Promise.all([
    visitor.get(path),
    visitor.get(`${path}/projects/${shownId}`),
    visitor.get(`/v1/people?query=joao ${key}`),
    visitor.get(`${path}/projects/${hiddenId}`),
  ]);

  const [page, project, found] = await Promise.all([
    readBody({ response: responses[0], schema: publicPersonSchema }),
    readBody({ response: responses[1], schema: publicProjectSchema }),
    readBody({ response: responses[2], schema: peopleSchema }),
  ]);

  expect(page.projects.map(({ id }) => id)).toStrictEqual([shownId]);
  expect(project.person.username).toBe(person.username);
  expect(found.people.map(({ username }) => username)).toStrictEqual([person.username]);
  expect(responses[3].status()).toBe(404);

  await api.put(`${path}/follow`);

  const ties = await Promise.all([api.get(`${path}/follow`), api.get("/v1/me/people")]);

  const [tie, followed] = await Promise.all([
    readBody({ response: ties[0], schema: personTieSchema }),
    readBody({ response: ties[1], schema: followedPeopleSchema }),
  ]);

  expect(tie).toStrictEqual({ following: true, isOwn: false });
  expect(followed.people.map(({ username }) => username)).toStrictEqual([person.username]);

  await db.insert(tables.blocks).values({ blockedId: userId, userId: person.id });

  const gone = await Promise.all([
    api.get(path),
    api.get(`${path}/projects/${shownId}`),
    api.get(`${path}/follow`),
    api.put(`${path}/follow`),
  ]);

  expect(gone.map((response) => response.status())).toStrictEqual([404, 404, 404, 404]);
  expect((await visitor.get(path)).status()).toBe(200);

  await Promise.all([api.dispose(), visitor.dispose()]);
});

test("a name somebody left still leads to their page, which says the one they go by now", async () => {
  const visitor = await request.newContext({ baseURL });
  const person = await personFixture({ name: "Lia Torres" });
  const username = `lia_${randomUUID().slice(0, 8)}`;
  await db.update(tables.users).set({ username }).where(eq(tables.users.id, person.id));

  const page = await readBody({
    response: await visitor.get(`/v1/people/${person.username}`),
    schema: publicPersonSchema,
  });

  expect(page).toMatchObject({ name: "Lia Torres", username });
});
