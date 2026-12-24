import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import { prisma } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { z } from "zod";
import { makeSchool } from "../../schools/e2e/school";
import { createBearerLearner } from "./helpers/bearer";

const SESSION = "x-zoonk-school-session";
const SIGNED_OUT = 401;

const codeSchema = z.object({ data: z.object({ code: z.string() }) });
const sessionSchema = z.object({ data: z.object({ token: z.string() }) });

const classesSchema = z.object({
  data: z.object({ classes: z.array(z.object({ id: z.string() })) }),
});

const picturesSchema = z.object({ data: z.object({ pictures: z.array(z.string()) }) });

const whoSchema = z.object({ data: z.object({ kind: z.string(), schools: z.array(z.unknown()) }) });

const classSchema = z.object({
  data: z.object({ students: z.array(z.object({ enrollmentId: z.string() })) }),
});

async function ask<Body>(
  api: APIRequestContext,
  { input = {}, name, schema }: { input?: object; name: string; schema: z.ZodType<Body> },
): Promise<Body> {
  const response = await api.post(`/v1/schools/${name}`, { data: input });

  expect(response.status(), `${name}: ${await response.text()}`).toBe(200);

  return schema.parse(await response.json());
}

test("a teacher's phone opens the day, and a student's gets in with the class's code and their pictures", async () => {
  const baseURL = process.env.E2E_BASE_URL ?? "";
  const { api: teacher, userId } = await createBearerLearner({ baseURL, prefix: "school" });
  const { email } = await prisma.user.findUniqueOrThrow({ where: { id: userId } });

  const schoolId = await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    name: "Riverbend School",
    staff: [
      { email, name: ["Grace", "Lin"], role: "principal" },
      { name: ["Nadia", "Okoro"], role: "counselor" },
    ],
  });

  const { data: who } = await ask(teacher, { name: "whoAmI", schema: whoSchema });

  expect(who).toMatchObject({ kind: "adult", schools: [{ id: schoolId }] });

  const { data: listed } = await ask(teacher, {
    input: { schoolId },
    name: "listClasses",
    schema: classesSchema,
  });

  const classId = listed.classes[0]?.id ?? "";

  const { data: opened } = await ask(teacher, {
    input: { classId, isNew: false },
    name: "openClassCode",
    schema: codeSchema,
  });

  const { data: seen } = await ask(teacher, {
    input: { classId },
    name: "seeClass",
    schema: classSchema,
  });

  const { data: keys } = await ask(teacher, {
    input: { enrollmentId: seen.students[0]?.enrollmentId, isNew: false },
    name: "openStudentPictures",
    schema: picturesSchema,
  });

  // Nobody is signed in on the child's tablet yet.
  const tablet = await request.newContext({ baseURL });

  const { data: session } = await ask(tablet, {
    input: {
      classCode: opened.code,
      given: keys.pictures.join(" "),
      isSharedDevice: true,
      number: 1,
    },
    name: "signInWithPictures",
    schema: sessionSchema,
  });

  const student = await request.newContext({
    baseURL,
    extraHTTPHeaders: { [SESSION]: session.token },
  });

  await ask(student, {
    name: "openMyDay",
    schema: z.object({ data: z.object({ today: z.string() }) }),
  });

  // Not the teacher's things, and nobody's when two people are in one request.
  const [foreign, mixed] = await Promise.all([
    student.post("/v1/schools/seeClass", { data: { classId } }),
    teacher.post("/v1/schools/seeClass", {
      data: { classId },
      headers: { [SESSION]: session.token },
    }),
  ]);

  expect([foreign.status(), mixed.status()]).toStrictEqual([404, SIGNED_OUT]);

  const file = await student.get(`/v1/schools/work-files/${randomUUID()}/a.webp`);

  expect(file.status()).toBe(404);

  await ask(student, { name: "leaveDevice", schema: z.object({ data: z.object({}) }) });
  const after = await student.post("/v1/schools/openMyDay", { data: {} });

  expect(after.status()).toBe(SIGNED_OUT);
});
