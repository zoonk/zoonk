import { randomUUID } from "node:crypto";
import { type APIRequestContext, request } from "@playwright/test";
import { db, foundRow } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { z } from "zod";
import { makeSchool } from "../../schools/e2e/school";
import { openStudentKeys } from "../../schools/e2e/student";
import { createBearerLearner } from "./helpers/bearer";

const SESSION = "x-zoonk-school-session";
const SIGNED_OUT = 401;

const sessionSchema = z.object({ data: z.object({ token: z.string() }) });

const classesSchema = z.object({
  data: z.object({ classes: z.array(z.object({ id: z.string() })) }),
});

const whoSchema = z.object({ data: z.object({ kind: z.string(), schools: z.array(z.unknown()) }) });

const daySchema = z.object({
  data: z.object({ classes: z.array(z.object({ classId: z.string() })) }),
});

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
  const { email } = foundRow(await db.query.users.findFirst({ where: { id: userId } }));

  const schoolId = await makeSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    name: "Riverbend School",
    staff: [
      { email, name: ["Grace", "Lin"], role: "principal" },
      { name: ["Grace", "Lin"], place: { inClass: "6A", subject: "math" }, role: "teacher" },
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

  // As the apps ask for it, with what each class does next.
  const { data: day } = await ask(teacher, {
    input: { bringsTomorrow: true, bringsTopics: true },
    name: "listToday",
    schema: daySchema,
  });

  expect(day.classes).toStrictEqual([{ classId }]);

  const { data: seen } = await ask(teacher, {
    input: { classId },
    name: "seeClass",
    schema: classSchema,
  });

  const { code, pictures } = await openStudentKeys({
    classId,
    enrollmentId: seen.students[0]?.enrollmentId ?? "",
    schoolId,
  });

  // Nobody is signed in on the child's tablet yet.
  const tablet = await request.newContext({ baseURL });

  const { data: session } = await ask(tablet, {
    input: { classCode: code, given: pictures.join(" "), isSharedDevice: true, number: 1 },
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
