import { randomUUID } from "node:crypto";
import { type User, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeEach, describe, expect, it } from "vitest";
import { type z } from "zod";
import { signInToSchool } from "../_test-utils/sign-in";
import { makeTeacherAlone } from "../_test-utils/teacher-alone";
import { ready } from "../_test-utils/test-school";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { unseal } from "../access/seal";
import { recordSecondStep } from "../access/second-step";
import { workInSchool } from "../access/work-in-school";
import { subjectGradesSchema } from "../classes/class-shape";
import { listClasses } from "../classes/list-classes";
import { deleteAboutChild } from "../data/forget-child";
import { holdRecords } from "../data/hold-records";
import { changePerson } from "../people/change-person";
import { changeCustody } from "../people/custody";
import { seeContacts } from "../people/family";
import { saveHomeAddress } from "../people/home-address";
import { joinPeople } from "../people/join-people";
import { seePerson } from "../people/see-person";
import { openSchool } from "../schools/open-school";
import { bring } from "./_test-utils/bring";
import { type DuolingoReport, writeDuolingoReport } from "./_test-utils/duolingo-report";
import { listStudentEmails } from "./_test-utils/list-student-emails";
import { BRAZIL, ENGLAND, MEXICO, TURKEY, UNITED_STATES } from "./_test-utils/ugly-files";
import { bringList } from "./bring-list";
import { forgetDueLists } from "./forget-list";
import { answerImport, fillImport, saveImport, startImport } from "./import-capabilities";
import { openContent } from "./import-content";
import { type ListAnswers } from "./list-contract";
import { seeImport } from "./see-import";
import { undoImport } from "./undo-import";

async function open(place: string, { confirmed = true } = {}) {
  const principal = await userFixture({ name: "Dana Cole" });
  const sessionId = await signInToSchool(principal);

  const opened = await openSchool({
    from: "typed",
    key: randomUUID(),
    name: "Riverbend School",
    place,
    timeZone: "UTC",
    town: "Alder",
  });

  if (opened.status !== "opened") {
    throw new Error(`The school is ${opened.status}`);
  }

  if (confirmed) {
    await recordSecondStep({ sessionId, userId: principal.id });

    await db
      .update(tables.schools)
      .set({ confirmedAt: new Date() })
      .where(eq(tables.schools.id, opened.schoolId));
  }

  return { principal, schoolId: opened.schoolId, sessionId };
}

async function look(schoolId: string, importId: string) {
  const seen = await askSchool(seeImport, { importId, schoolId });

  if (seen.status !== "ready" || !seen.data) {
    throw new Error(seen.status);
  }

  return seen.data;
}

async function readSchool(schoolId: string) {
  return inSchools({ read: [schoolId] }, async (client) => ({
    classes: await client.query.schoolClasses.findMany({
      columns: { gradeKeys: true, name: true, shift: true },
      orderBy: { name: "asc" },
    }),
    contacts: await client.$count(tables.contacts),
    guardians: await client.query.guardians.findMany({
      columns: { getsMessages: true, mayPickUp: true, maySee: true, relation: true },
    }),
    people: await client.query.schoolPeople.findMany({
      columns: {
        birthDate: true,
        familyName: true,
        givenName: true,
        id: true,
        officialNumbers: true,
      },
      orderBy: { searchName: "asc" },
      with: {
        enrollments: {
          columns: { number: true },
          with: { schoolClass: { columns: { name: true } } },
        },
        roles: {
          columns: { reach: true, role: true },
          with: {
            classSubject: {
              columns: { subjectKey: true },
              with: { schoolClass: { columns: { name: true } } },
            },
          },
        },
      },
    }),
  }));
}

type School = Awaited<ReturnType<typeof readSchool>>;

function listStudents({ people }: School) {
  return people
    .filter(({ enrollments }) => enrollments.length > 0)
    .map(({ enrollments, familyName, givenName }) =>
      [givenName, familyName, enrollments[0]?.schoolClass.name, enrollments[0]?.number]
        .filter(Boolean)
        .join(" "),
    )
    .toSorted((a, b) => a.localeCompare(b));
}

const FIXED: Partial<ListAnswers> = {
  classes: { girassol: ["pequenas"] },
  rows: { "1.6": { name: "Luís Carvalho" } },
};

describe("bringing a school's people", () => {
  let principal: User;
  let schoolId: string;

  beforeEach(async () => {
    ({ principal, schoolId } = await open("BR"));
  });

  it("asks only the doubts, saves everyone in one go, and once", async () => {
    const importId = await bring(schoolId, BRAZIL);
    const seen = await look(schoolId, importId);

    expect(seen).toMatchObject({
      counts: { classes: 2, families: 3, known: 0, staff: 3, students: 4 },
      doubts: {
        classes: [{ name: "Girassol", students: 1 }],
        noClass: 0,
        rows: [{ problem: "letter", row: 6 }],
        samePerson: [],
      },
      left: 1,
      leftOut: ["Religião"],
    });

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toStrictEqual({
      reason: "classWithoutGrade",
      status: "refused",
    });

    await changeSchool(answerImport, { answers: FIXED, importId, schoolId });

    const saves = await Promise.all([
      changeSchool(saveImport, { importId, schoolId }),
      changeSchool(saveImport, { importId, schoolId }),
    ]);

    expect(saves.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    const school = await readSchool(schoolId);

    expect(listStudents(school)).toStrictEqual([
      "Eduarda Lima 6º Ano A 3",
      "João dos Santos Albuquerque Girassol 1",
      "José Conceição de Lima 6º Ano A 2",
      "Luís Carvalho Girassol 2",
      "Maria Eduarda dos Santos Albuquerque 6º Ano A 1",
    ]);

    expect(school.classes).toStrictEqual([
      { gradeKeys: ["6"], name: "6º Ano A", shift: "morning" },
      { gradeKeys: ["pequenas"], name: "Girassol", shift: "afternoon" },
    ]);

    // One mother of two, who hears from the school, and nobody said who picks the children up.
    expect(school.guardians).toHaveLength(5);

    expect(new Set(school.guardians.map((one) => JSON.stringify(one)))).toStrictEqual(
      new Set([
        JSON.stringify({ getsMessages: true, mayPickUp: false, maySee: true, relation: "mother" }),
      ]),
    );

    expect(
      school.people
        .filter(({ roles }) => roles.length > 0)
        .map(({ givenName, roles }) => [
          givenName,
          roles
            .map(({ classSubject, reach, role }) =>
              classSubject
                ? `${role} ${classSubject.subjectKey} ${classSubject.schoolClass.name}`
                : `${role} ${reach}`,
            )
            .toSorted(),
        ]),
    ).toStrictEqual([
      ["Caio", ["Merendeiro school"]],
      ["Dana", ["principal school"]],
      [
        "Marina",
        [
          // Math is only on 6A's line, so nobody gave her the other class's.
          "teacher math 6º Ano A",
          "teacher science 6º Ano A",
          "teacher science Girassol",
        ],
      ],
      ["Rita", ["office school"]],
    ]);
  });

  it("is undone whole, and goes in again", async () => {
    const before = await readSchool(schoolId);
    const first = await bring(schoolId, BRAZIL);
    await changeSchool(answerImport, { answers: FIXED, importId: first, schoolId });
    await changeSchool(saveImport, { importId: first, schoolId });
    const saved = await readSchool(schoolId);

    await expect(changeSchool(undoImport, { importId: first, schoolId })).resolves.toMatchObject({
      data: { kept: 0 },
      status: "ready",
    });

    await expect(readSchool(schoolId)).resolves.toStrictEqual(before);

    const second = await bring(schoolId, BRAZIL);
    await changeSchool(answerImport, { answers: FIXED, importId: second, schoolId });
    await changeSchool(saveImport, { importId: second, schoolId });

    expect(listStudents(await readSchool(schoolId))).toStrictEqual(listStudents(saved));

    const third = await bring(schoolId, BRAZIL);
    await changeSchool(answerImport, { answers: FIXED, importId: third, schoolId });

    await expect(look(schoolId, third)).resolves.toMatchObject({
      counts: { known: 5, students: 5 },
      // Nothing but his name says who he is.
      doubts: { rows: [], samePerson: [{ people: [{ isHere: true, name: "Caio Prado" }, {}] }] },
    });

    await expect(changeSchool(saveImport, { importId: third, schoolId })).resolves.toMatchObject({
      // Caio again, since nobody said the two are one.
      data: { classes: 0, people: 1 },
    });
  });

  it("brings a home address from one column or several, and takes back only what it wrote", async () => {
    const readHomes = async () => {
      const rows = await workInSchool(schoolId, ({ db: client }) =>
        client.query.schoolPeople.findMany({
          columns: { givenName: true, homeAddress: true, id: true },
          orderBy: { givenName: "asc" },
          where: { enrollments: true },
        }),
      );

      return (rows ?? []).map(({ givenName, homeAddress, id }) => ({
        address: homeAddress && unseal(homeAddress),
        givenName,
        id,
      }));
    };

    const first = await bring(schoolId, "Matrícula,Nome,Turma\n1077,Ana Lima,6A\n1078,Bia Reis,6A");
    await changeSchool(saveImport, { importId: first, schoolId });

    const second = await bring(
      schoolId,
      "Matrícula,Nº,Nome,Turma,Rua,Nº,Bairro,CEP\n1077,4,Ana Lima,6A,Rua das Flores,12,Centro,40000-000\n1078,5,Bia Reis,6A,Rua do Sol,9,Centro,",
    );

    await changeSchool(saveImport, { importId: second, schoolId });
    const [ana, bia] = await readHomes();

    expect([ana, bia]).toMatchObject([
      { address: "Rua das Flores, 12, Centro, 40000-000", givenName: "Ana" },
      { address: "Rua do Sol, 9, Centro", givenName: "Bia" },
    ]);

    const moved = { address: "Rua Nova, 3", personId: bia?.id ?? "" };

    await expect(changeSchool(saveHomeAddress, moved)).resolves.toMatchObject({ status: "ready" });

    await changeSchool(undoImport, { importId: second, schoolId });

    await expect(readHomes()).resolves.toMatchObject([
      { address: null },
      { address: "Rua Nova, 3" },
    ]);

    await expect(askSchool(seeContacts, { personId: bia?.id ?? "" })).resolves.toMatchObject({
      data: { homeAddress: "Rua Nova, 3" },
    });
  });

  it("brings what each student logs in with, never one that's taken, and takes it back", async () => {
    const readEmails = () => inSchools({ read: [schoolId] }, listStudentEmails);

    const first = await bring(
      schoolId,
      "Matrícula,Nome,Turma,Email do aluno,Nome da mãe,Email da mãe\n1077,Ana Lima,9A,ana@uni.example,Rosa Lima,rosa@mail.example\n1078,Bia Reis,9A,,,",
    );

    await changeSchool(saveImport, { importId: first, schoolId });

    await expect(readEmails()).resolves.toStrictEqual(["Ana ana@uni.example"]);

    // Ana's is hers, her mother's never opens Ana's page, and Bia gets her own.
    const second = await bring(
      schoolId,
      "Matrícula,Nome,Turma,Email do aluno\n1077,Ana Lima,9A,rosa@mail.example\n1078,Bia Reis,9A,bia@uni.example\n1079,Caio Dias,9A,ana@uni.example",
    );

    await changeSchool(saveImport, { importId: second, schoolId });

    await expect(readEmails()).resolves.toStrictEqual([
      "Ana ana@uni.example",
      "Bia bia@uni.example",
    ]);

    await changeSchool(undoImport, { importId: second, schoolId });

    await expect(readEmails()).resolves.toStrictEqual(["Ana ana@uni.example"]);

    // A later list has a father with what Ana logs in with, so he gets everything but that.
    const third = await bring(
      schoolId,
      "Matrícula,Nome,Turma,Nome do pai,Email do pai,Telefone do pai\n1077,Ana Lima,9A,Davi Lima,ana@uni.example,(11) 98765-4321",
    );

    await changeSchool(saveImport, { importId: third, schoolId });

    const father = await inSchools({ read: [schoolId] }, (client) =>
      client.query.contacts.findMany({
        columns: { address: true },
        where: { person: { givenName: "Davi" } },
      }),
    );

    expect(father).toStrictEqual([{ address: "+5511987654321" }]);
  });

  it("keeps whoever something was added to since, with their class and their family", async () => {
    const importId = await bring(schoolId, BRAZIL);
    await changeSchool(answerImport, { answers: FIXED, importId, schoolId });
    await changeSchool(saveImport, { importId, schoolId });

    await workInSchool(schoolId, async ({ db: client }) => {
      const maria = foundRow(
        await client.query.schoolPeople.findFirst({ where: { givenName: "Maria Eduarda" } }),
      );

      await client
        .insert(tables.personNotes)
        .values({
          area: "notes",
          happenedOn: new Date("2026-12-20"),
          kind: "good",
          personId: maria.id,
        });
    });

    await changeSchool(undoImport, { importId, schoolId });
    const school = await readSchool(schoolId);

    expect(listStudents(school)).toStrictEqual(["Maria Eduarda dos Santos Albuquerque 6º Ano A 1"]);
    expect(school.guardians).toHaveLength(1);
    expect(school.contacts).toBe(2);
    expect(school.classes.map(({ name }) => name)).toStrictEqual(["6º Ano A"]);
  });

  it("puts whoever has a class into the groups a second list says, and leaves their own", async () => {
    const save = async (list: string) => {
      const importId = await bring(schoolId, list);
      await changeSchool(saveImport, { importId, schoolId });
    };

    await save(
      "Nome,Nascimento,Turma\nAna Lima,2014-03-02,6A\nBia Reis,2014-05-09,6A\nCaio Dias,2014-08-21,6B",
    );

    await save(
      "Nome,Nascimento,Turma\nAna Lima,2014-03-02,6C\nCaio Dias,2014-08-21,6C\nBia Reis,2014-05-09,6B",
    );

    const places = await inSchools({ read: [schoolId] }, (client) =>
      client.query.enrollments.findMany({
        columns: { kind: true },
        with: {
          person: { columns: { givenName: true } },
          schoolClass: { columns: { name: true } },
        },
      }),
    );

    // 6B is somebody's own class, so whether Bia moves there is a person's to say.
    expect(
      places
        .map(({ kind, person, schoolClass }) => `${person.givenName} ${schoolClass.name} ${kind}`)
        .toSorted(),
    ).toStrictEqual([
      "Ana 6A main",
      "Ana 6C extra",
      "Bia 6A main",
      "Caio 6B main",
      "Caio 6C extra",
    ]);
  });

  it("gives a new child to the record a parent signs in with, when they once had two", async () => {
    const save = async (list: string) => {
      const importId = await bring(schoolId, list);
      await changeSchool(saveImport, { importId, schoolId });
    };

    const contact = { address: "+5511987654321", channel: "text" as const };

    const keptId = await workInSchool(schoolId, async ({ db: client }) => {
      const kept = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({ familyName: "Lima", givenName: "Rosa", searchName: "rosa lima" })
          .returning(),
      );

      const other = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({
            familyName: "Lima",
            givenName: "Rosa",
            mergedIntoId: kept.id,
            searchName: "rosa lima",
          })
          .returning(),
      );

      await client.insert(tables.contacts).values({ ...contact, personId: kept.id });
      await client.insert(tables.contacts).values({ ...contact, personId: other.id });
      return kept.id;
    });

    await save("Nome,Turma,Mãe,Telefone da mãe\nBia Lima,6A,Rosa Lima,11 98765-4321");

    const adultIds = await inSchools({ read: [schoolId] }, async (client) => {
      const links = await client.query.guardians.findMany({
        where: { child: { givenName: "Bia" } },
      });

      return links.map(({ adultId }) => adultId);
    });

    expect(adultIds).toStrictEqual([keptId]);
  });

  it("never gives back what somebody took from an adult, on a joined record and with a new phone", async () => {
    const save = async (list: string) => {
      const importId = await bring(schoolId, list);
      await ready(changeSchool(saveImport, { importId, schoolId }));
    };

    const readLinks = () =>
      inSchools({ read: [schoolId] }, (client) =>
        client.query.guardians.findMany({
          columns: { adultId: true, maySee: true },
          with: { child: { columns: { givenName: true, id: true } } },
        }),
      );

    await save("Nome,Turma,Nome do pai,Telefone do pai\nAna B. Lima,6A,Rui Lima,(11) 98765-4321");

    const [link] = await readLinks();
    const { adultId = "", child } = link ?? {};
    const otherId = child?.id ?? "";

    await ready(
      changeSchool(changeCustody, { adultId, change: { maySee: false }, personId: otherId }),
    );

    await save("Nome,Turma,Data de nascimento\nAna Lima,6A,12/03/2015");

    const { id: personId } = await inSchools({ read: [schoolId] }, (client) =>
      client.query.schoolPeople
        .findFirst({ where: { givenName: "Ana", id: { ne: otherId } } })
        .then(foundRow),
    );

    await ready(changeSchool(joinPeople, { otherId, personId }));

    await save(
      [
        "Nome,Turma,Data de nascimento,Nome do pai,Telefone do pai",
        "Ana Lima,6A,12/03/2015,Rui Lima,(11) 91234-5678",
      ].join("\n"),
    );

    await expect(readLinks()).resolves.toMatchObject([{ adultId, maySee: false }]);

    // The page somebody still has open on the record that was joined changes the same adult.
    await ready(
      changeSchool(changeCustody, { adultId, change: { mayPickUp: true }, personId: otherId }),
    );

    await expect(readLinks()).resolves.toHaveLength(1);
  });

  it("is closed to a teacher of the school", async () => {
    const importId = await bring(schoolId, "Nome,Turma\nAna Lima,6A");
    const teacher = await userFixture({ name: "Marina Alves" });

    const personId = await workInSchool(schoolId, async ({ db: client }) => {
      const person = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({ givenName: "Marina", searchName: "marina" })
          .returning(),
      );

      await client
        .insert(tables.schoolRoles)
        .values({ personId: person.id, reach: "school", role: "coordinator" });

      return person.id;
    });

    await db
      .insert(tables.schoolLogins)
      .values({ personId: personId ?? "", schoolId, userId: teacher.id });

    await signInToSchool(teacher);

    await expect(askSchool(seeImport, { importId, schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await signInToSchool(principal);

    await expect(look(schoolId, importId)).resolves.toMatchObject({ state: "asking" });
  });
});

describe("who may bring what", () => {
  it("asks for the second step before children, families and roles are saved or taken back", async () => {
    const { principal, schoolId } = await open("BR");
    const importId = await bring(schoolId, "Nome,Turma,Mãe\nAna Lima,6A,Rosa Lima");
    await signInToSchool(principal);

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });

    const sessionId = await signInToSchool(principal);
    await recordSecondStep({ sessionId, userId: principal.id });

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toMatchObject({
      status: "ready",
    });

    await signInToSchool(principal);

    await expect(changeSchool(undoImport, { importId, schoolId })).resolves.toStrictEqual({
      status: "secondStepNeeded",
    });
  });

  it("leaves out what someone's own role can't change", async () => {
    const { schoolId } = await open("BR");
    const clerk = await userFixture({ name: "Rita Nunes" });

    await db
      .update(tables.schools)
      .set({ settings: { roles: { clerk: { access: { people: "change" } } } } })
      .where(eq(tables.schools.id, schoolId));

    const personId = await workInSchool(schoolId, async ({ db: client }) => {
      const person = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({ givenName: "Rita", searchName: "rita" })
          .returning(),
      );

      await client
        .insert(tables.schoolRoles)
        .values({ personId: person.id, reach: "school", role: "clerk" });

      return person.id;
    });

    await db
      .insert(tables.schoolLogins)
      .values({ personId: personId ?? "", schoolId, userId: clerk.id });

    const sessionId = await signInToSchool(clerk);
    await recordSecondStep({ sessionId, userId: clerk.id });

    const importId = await bring(
      schoolId,
      'Nome,Turma,Cargo,E-mail,Mãe,Endereço\nAna Lima,6A,Aluno,,Rosa Lima,"Rua do Sol, 9"\nCaio Prado,,Diretor,caio@example.com,,',
    );

    await changeSchool(saveImport, { importId, schoolId });
    const school = await readSchool(schoolId);
    const caio = school.people.find(({ givenName }) => givenName === "Caio");

    expect(listStudents(school)).toStrictEqual(["Ana Lima 6A 1"]);
    expect(school.guardians).toStrictEqual([]);
    expect(school.contacts).toBe(0);

    await expect(
      workInSchool(schoolId, ({ db: client }) =>
        client.$count(
          tables.schoolPeople,
          matching.schoolPeople({ homeAddress: { isNotNull: true } }),
        ),
      ),
    ).resolves.toBe(0);

    // His job has a name and reaches nothing until someone who may give it does.
    expect(caio?.roles).toStrictEqual([
      { classSubject: null, reach: "schoolClass", role: "principal" },
    ]);
  });
});

describe("a school nobody confirmed", () => {
  it("keeps first names only, even of a list sent past the screen that trims it", async () => {
    const { schoolId } = await open("US", { confirmed: false });
    const started = await changeSchool(startImport, { fileName: "list", schoolId });
    const importId = started.status === "ready" ? started.data.importId : "";

    await changeSchool(fillImport, {
      chosen: {},
      importId,
      leftOut: [],
      schoolId,
      sheets: [
        {
          name: null,
          rows: [
            ["Name", "Class", "DOB", "Mother", "Mother phone"],
            ["Ana Lima", "6A", "3/9/2015", "Rosa Lima", "(503) 555-0123"],
            ["Be?n Ito", "6A", "4/9/2015", "", ""],
          ],
        },
      ],
    });

    await changeSchool(answerImport, {
      answers: { rows: { "0.3": { birthDate: "2015-04-09", name: "Ben Itoyama" } } },
      importId,
      schoolId,
    });

    const content = await inSchools({ read: [schoolId] }, (client) =>
      client.query.schoolImports.findFirst({ where: { id: importId } }).then(foundRow),
    );

    expect(unseal(content.content)).not.toMatch(/Lima|Ito|2015|555|Rosa/u);

    await changeSchool(saveImport, { importId, schoolId });

    expect(listStudents(await readSchool(schoolId))).toStrictEqual(["Ana 6A 2", "Ben 6A 1"]);
  });

  it("saves first names and classes, and the whole list completes them once it is", async () => {
    const { principal, schoolId, sessionId } = await open("US", { confirmed: false });
    const first = await bring(schoolId, UNITED_STATES);
    await changeSchool(saveImport, { importId: first, schoolId });
    const practice = await readSchool(schoolId);

    expect(listStudents(practice)).toStrictEqual([
      "Arjun 6A 2",
      "Chidi K-1 1",
      "Ella 6A 1",
      "Leonard 8B 1",
      "Maya 3A 1",
      "Maya J. 3A 2",
    ]);

    expect(practice.guardians).toStrictEqual([]);
    expect(practice.contacts).toBe(0);

    expect(
      practice.people.every(({ birthDate, officialNumbers }) => !birthDate && !officialNumbers),
    ).toBe(true);

    await db
      .update(tables.schools)
      .set({ confirmedAt: new Date() })
      .where(eq(tables.schools.id, schoolId));

    // What's in the list is no longer harmless, so saving it asks for the second step first.
    await recordSecondStep({ sessionId, userId: principal.id });

    const second = await bring(schoolId, UNITED_STATES);
    const seen = await look(schoolId, second);

    // Two Mayas in one class, so somebody says which is which.
    expect(seen.counts).toMatchObject({ known: 3, students: 5 });

    const named = (one: string, other: string) =>
      seen.doubts.samePerson.find(
        ({ people }) => people[0]?.name === one && people[1]?.name === other,
      )?.id ?? "";

    await changeSchool(answerImport, {
      answers: {
        samePerson: {
          [named("Maya J.", "Maya J. Singh")]: true,
          [named("Maya", "Maya J. Singh")]: false,
          [named("Maya", "Maya Singh")]: true,
        },
      },
      importId: second,
      schoolId,
    });

    await expect(look(schoolId, second)).resolves.toMatchObject({
      counts: { known: 5, students: 5 },
      doubts: { samePerson: [] },
    });

    await changeSchool(saveImport, { importId: second, schoolId });

    const whole = await readSchool(schoolId);

    expect(listStudents(whole)).toStrictEqual([
      "Arjun Singh 6A 2",
      "Chidi Okafor K-1 1",
      "Ella 6A 1",
      "Leonard Vance 8B 1",
      "Maya J. Singh 3A 2",
      "Maya Singh 3A 1",
    ]);

    expect(whole.guardians).toHaveLength(5);

    await changeSchool(undoImport, { importId: second, schoolId });

    expect(listStudents(await readSchool(schoolId))).toStrictEqual(listStudents(practice));
  });
});

const IDS = "Student Name,Student ID,Homeroom,DOB";

async function openWith(list: string) {
  const { schoolId } = await open("US");
  await changeSchool(saveImport, { importId: await bring(schoolId, list), schoolId });
  return schoolId;
}

describe("a year that closed", () => {
  it("gets nobody from a list, and loses nobody one had brought", async () => {
    const schoolId = await openWith("Name,Class\nAva Lind,3A\nBen Ito,3A");

    const [saved] = await inSchools({ read: [schoolId] }, (client) =>
      client.query.schoolImports.findMany(),
    );

    const before = await readSchool(schoolId);

    const importId = await bring(schoolId, "Name,Class\nClara Costa,7A\nMaria Cruz,7A");

    await workInSchool(schoolId, ({ db: client }) =>
      client.update(tables.schoolYears).set({ state: "closed" }),
    );

    const refused = { reason: "yearClosed", status: "refused" };

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toStrictEqual(refused);

    await expect(
      changeSchool(undoImport, { importId: saved?.id ?? "", schoolId }),
    ).resolves.toStrictEqual(refused);

    await expect(readSchool(schoolId)).resolves.toStrictEqual(before);
  });
});

describe("a child another list names", () => {
  it("never gets another child's name or mother", async () => {
    const schoolId = await openWith(`${IDS}\nAna,11111,6A,4/9/2014\nJill Ray,22222,6A,11/30/2014`);

    const importId = await bring(
      schoolId,
      `${IDS},Parent/Guardian 1\nAna Green,99999,6A,11/30/2015,Sally Green\nEve Moss,88888,6A,11/29/2015,Fred Moss`,
    );

    await expect(look(schoolId, importId)).resolves.toMatchObject({ counts: { known: 0 } });

    await changeSchool(saveImport, { importId, schoolId });

    const children = await inSchools({ read: [schoolId] }, (client) =>
      client.query.schoolPeople.findMany({
        columns: { familyName: true },
        orderBy: { searchName: "asc" },
        where: { givenName: "Ana" },
        with: { adults: { columns: {}, with: { adult: { columns: { givenName: true } } } } },
      }),
    );

    expect(children).toStrictEqual([
      { adults: [], familyName: null },
      { adults: [{ adult: { givenName: "Sally" } }], familyName: "Green" },
    ]);
  });

  it("goes in beside a brother or a sister who carries the same number", async () => {
    const schoolId = await openWith(
      "Student Name,Student ID,Homeroom\nAna Green,500,6A\nTom Green,500,7A\nEve Moss,600,7A",
    );

    expect(listStudents(await readSchool(schoolId))).toStrictEqual([
      "Ana Green 6A 1",
      "Eve Moss 7A 2",
      "Tom Green 7A 1",
    ]);
  });

  it("keeps what the office corrected when the list is undone", async () => {
    const schoolId = await openWith(`${IDS}\nAna,11111,6A,4/9/2014\nJill,22222,6A,11/30/2014`);

    const importId = await bring(
      schoolId,
      `${IDS}\nAna Green,11111,6A,4/9/2014\nJill Ray,22222,6A,11/30/2014`,
    );

    await changeSchool(saveImport, { importId, schoolId });

    const completed = await readSchool(schoolId);
    const ana = completed.people.find(({ givenName }) => givenName === "Ana");

    expect(ana?.familyName).toBe("Green");

    await changeSchool(changePerson, {
      facts: {
        birthDate: "2014-04-09",
        familyName: "Garcia",
        givenName: "Ana",
        numbers: [{ label: "Student ID", value: "11111" }],
      },
      personId: ana?.id ?? "",
    });

    await changeSchool(undoImport, { importId, schoolId });

    expect(listStudents(await readSchool(schoolId))).toStrictEqual([
      "Ana Garcia 6A 1",
      "Jill 6A 2",
    ]);
  });
});

describe("a class of several grades", () => {
  it("is saved only once everybody has theirs, and grows with a child of another", async () => {
    const { schoolId } = await open("US");
    const importId = await bring(schoolId, "Name,Class\nAva Lind,5/6 Oak\nBen Ito,5/6 Oak");

    await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toStrictEqual({
      reason: "whichGrade",
      status: "refused",
    });

    const rows = { "0.2": { gradeKey: "6" }, "0.3": { gradeKey: "5" } };
    await changeSchool(answerImport, { answers: { rows }, importId, schoolId });
    await changeSchool(saveImport, { importId, schoolId });

    const more = await bring(schoolId, "Name,Class,Grade\nCal Reid,5/6 Oak,7");
    await changeSchool(saveImport, { importId: more, schoolId });

    const [classes, places] = await inSchools({ read: [schoolId] }, async (client) => [
      await client.query.schoolClasses.findMany({ columns: { gradeKeys: true, name: true } }),
      await client.query.enrollments.findMany({
        columns: { gradeKey: true },
        orderBy: { person: { givenName: "asc" } },
      }),
    ]);

    expect(classes).toStrictEqual([{ gradeKeys: ["5", "6", "7"], name: "5/6 Oak" }]);
    expect(places.map(({ gradeKey }) => gradeKey)).toStrictEqual(["6", "5", "7"]);
  });
});

describe("the language a family is written to in", () => {
  it("is the one the list says when we know it, and the school's own when we don't", async () => {
    const schoolId = await openWith(
      [
        "Student Name,Home Language,Homeroom,Mother,Mother phone",
        "Eve Moss,Português,6A,Rosa Moss,(503) 555-0123",
        "Sarah Fox,Spanish and English,6A,Lena Fox,(503) 555-0147",
      ].join("\n"),
    );

    const { people } = await readSchool(schoolId);

    const see = async (givenName: string) => {
      const personId = people.find((person) => person.givenName === givenName)?.id ?? "";
      const person = await askSchool(seePerson, { personId });
      const contacts = await askSchool(seeContacts, { personId });

      return [
        person.status === "ready" && person.data.languages,
        contacts.status === "ready" && contacts.data.adults[0]?.contacts[0]?.language,
      ];
    };

    await expect(see("Eve")).resolves.toStrictEqual([["Português"], "pt"]);
    await expect(see("Sarah")).resolves.toStrictEqual([["Spanish and English"], "en"]);
  });
});

describe("each country's own list", () => {
  it.each([
    { file: UNITED_STATES, place: "US" },
    { file: MEXICO, place: "MX" },
    { file: ENGLAND, place: "GB" },
    { file: TURKEY, place: "TR" },
  ])("goes in, is undone and goes in again in $place", async ({ file, place }) => {
    const { schoolId } = await open(place);
    const before = await readSchool(schoolId);

    async function save() {
      const importId = await bring(schoolId, file);
      const { doubts, grades } = await look(schoolId, importId);

      const classes = Object.fromEntries(
        doubts.classes.map(({ key }) => [key, grades.slice(0, 1).map((grade) => grade.key)]),
      );

      await changeSchool(answerImport, { answers: { classes }, importId, schoolId });

      await expect(changeSchool(saveImport, { importId, schoolId })).resolves.toMatchObject({
        status: "ready",
      });

      return { importId, students: listStudents(await readSchool(schoolId)) };
    }

    const first = await save();

    expect(first.students.length).toBeGreaterThan(1);

    await changeSchool(undoImport, { importId: first.importId, schoolId });

    await expect(readSchool(schoolId)).resolves.toStrictEqual(before);

    const second = await save();

    expect(second.students).toStrictEqual(first.students);
  });
});

/** Somebody asked the school to keep a student's records, or everybody's. */
function hold(schoolId: string, personId: string | null) {
  return changeSchool(holdRecords, {
    askedBy: "The county court",
    personId,
    schoolId,
    until: new Date(Date.now() + 365 * MS_PER_DAY).toISOString().slice(0, 10),
    why: "A case",
  });
}

/** Past the days a list can be taken back in. */
const later = () => new Date(Date.now() + 90 * MS_PER_DAY);

async function readLists(schoolId: string) {
  const lists = await workInSchool(schoolId, ({ db: client }) =>
    client.query.schoolImports.findMany({
      columns: { content: true, id: true },
      orderBy: { id: "asc" },
    }),
  );

  return lists ?? [];
}

describe("a list, later", () => {
  it("stays, and can't be taken back, while everybody's records have to be kept", async () => {
    const { schoolId } = await open("US");
    const takenBack = await bring(schoolId, "Name,Class\nCy Moss,4A");
    await changeSchool(saveImport, { importId: takenBack, schoolId });
    await ready(changeSchool(undoImport, { importId: takenBack, schoolId }));
    const importId = await bring(schoolId, "Name,Class\nAva Lind,3A");
    await changeSchool(saveImport, { importId, schoolId });
    const lists = await readLists(schoolId);

    expect(lists).toHaveLength(2);

    await ready(hold(schoolId, null));

    await expect(changeSchool(undoImport, { importId, schoolId })).resolves.toMatchObject({
      reason: "held",
      status: "refused",
    });

    await forgetDueLists({ now: later() });

    await expect(readLists(schoolId)).resolves.toStrictEqual(lists);
  });

  it("can't be taken back with a student on it whose records have to be kept, and later says only what it says of them", async () => {
    const { schoolId } = await open("US");
    const other = await bring(schoolId, "Name,Class\nCy Moss,4A");
    await changeSchool(saveImport, { importId: other, schoolId });
    const importId = await bring(schoolId, "Name,Class\nAva Lind,3A\nBen Ito,3A");
    await changeSchool(saveImport, { importId, schoolId });
    const { people } = await readSchool(schoolId);
    const ava = people.find(({ givenName }) => givenName === "Ava");
    await ready(hold(schoolId, ava?.id ?? ""));

    await expect(changeSchool(undoImport, { importId, schoolId })).resolves.toMatchObject({
      reason: "held",
    });

    await forgetDueLists({ now: later() });

    const [left, ...others] = await readLists(schoolId);
    const said = JSON.stringify(openContent(left?.content ?? ""));

    expect(others).toStrictEqual([]);
    expect(said).toContain("Ava Lind");
    expect(said).not.toContain("Ben");
  });

  it("is forgotten once it can't be undone, and the people it brought stay", async () => {
    const { schoolId } = await open("US");
    const importId = await bring(schoolId, "Name,Class\nAva Lind,3A");
    await changeSchool(saveImport, { importId, schoolId });

    // Everybody else's lists here are due in the real month, so this one's month is long gone.
    const saved = new Date("2001-03-01T12:00:00Z");
    const after = (days: number) => new Date(saved.getTime() + days * MS_PER_DAY);

    await workInSchool(schoolId, async ({ db: client }) => {
      await client
        .update(tables.schoolImports)
        .set({ savedAt: saved })
        .where(eq(tables.schoolImports.id, importId));
      // It was started two days before somebody saved it.
      await client
        .update(tables.schoolDues)
        .set({ dueAt: after(28) })
        .where(eq(tables.schoolDues.rowId, importId));
    });

    const count = () =>
      workInSchool(schoolId, async ({ db: client }) => ({
        due: await client.$count(
          tables.schoolDues,
          matching.schoolDues({ kind: "forgetList", rowId: importId }),
        ),
        lists: await client.$count(tables.schoolImports),
        students: await client.$count(tables.enrollments),
      }));

    await forgetDueLists({ now: after(29) });

    await expect(count()).resolves.toStrictEqual({ due: 1, lists: 1, students: 1 });

    await forgetDueLists({ now: after(31) });

    await expect(count()).resolves.toStrictEqual({ due: 0, lists: 0, students: 1 });
  });

  it("forgets a student the office calls something else by now, and nobody beside them", async () => {
    const { schoolId } = await open("US");

    const importId = await bring(
      schoolId,
      "Name,Class,Mother,Phone\nAva Lind,3A,Mia Lind,+1 503 555 0101\nBen Ito,3A,Kei Ito,+1 503 555 0102",
    );

    await changeSchool(saveImport, { importId, schoolId });

    const { id: personId } = await workInSchool(schoolId, ({ db: client }) =>
      client
        .update(tables.schoolPeople)
        .set({ familyName: "Reed", givenName: "Avery" })
        .where(matching.schoolPeople({ givenName: "Ava" }))
        .returning(),
    ).then((rows) => foundRow(rows ?? []));

    await deleteAboutChild({ personId, schoolId });

    const row = await workInSchool(schoolId, ({ db: client }) =>
      client.query.schoolImports.findFirst({ where: { id: importId } }),
    );

    expect(openContent(row?.content ?? "").sheets).toStrictEqual([
      {
        name: null,
        rows: [
          ["Name", "Class", "Mother", "Phone"],
          ["", "", "", ""],
          ["Ben Ito", "3A", "Kei Ito", "+1 503 555 0102"],
        ],
      },
    ]);
  });
});

/** What a teacher picks for a class on the check page. */
type Picked = NonNullable<z.input<typeof saveImport.input>["languages"]>[string];

const SPANISH: Picked = { to: "es" };
const french = (name: string) => ({ language: "French", name });

async function bringReports(schoolId: string, reports: readonly DuolingoReport[]): Promise<string> {
  const files = reports.map((report) => ({
    bytes: new TextEncoder().encode(writeDuolingoReport(report)),
    name: "class.csv",
    type: "text/csv",
  }));

  const brought = await bringList({ schoolId, source: { files } });

  if (brought.status !== "ready") {
    throw new Error(brought.status);
  }

  return brought.importId;
}

/** Says each class's grade, then adds everyone. */
async function addReports({
  grades = {},
  languages,
  reports,
  schoolId,
}: {
  grades?: Record<string, string[]>;
  languages: Record<string, Picked>;
  reports: readonly DuolingoReport[];
  schoolId: string;
}) {
  const importId = await bringReports(schoolId, reports);
  await changeSchool(answerImport, { answers: { classes: grades }, importId, schoolId });
  const seen = await look(schoolId, importId);

  return {
    importId,
    saved: await changeSchool(saveImport, { importId, languages, schoolId }),
    seen,
  };
}

async function readLanguageClasses(schoolId: string) {
  const classes = await inSchools({ read: [schoolId] }, (client) =>
    client.query.schoolClasses.findMany({
      columns: { gradeKeys: true, name: true },
      orderBy: { name: "asc" },
      with: { enrollments: { with: { person: true } }, subjects: { columns: { grades: true } } },
    }),
  );

  return classes.map(({ enrollments, gradeKeys, name, subjects }) => ({
    gradeKeys,
    languages: subjects.flatMap(({ grades }) =>
      subjectGradesSchema
        .parse(grades)
        .flatMap(({ language }) => (language ? [`${language.from} ${language.to}`] : [])),
    ),
    name,
    students: enrollments
      .map(({ person }) => [person.givenName, person.familyName].filter(Boolean).join(" "))
      .toSorted((first, second) => first.localeCompare(second)),
  }));
}

describe("moving language classes from Duolingo", () => {
  it("keeps no accounts, brings every class by its own name, and takes them all back at once", async () => {
    const { schoolId } = await open("US");

    const reports = [
      { names: ["Mia Wong", "Leo Park"], room: "3rd Period Spanish" },
      { names: ["Ana Lopez"], room: "ESL 3" },
      { names: ["Ben Ito", "Zoe Hall"], room: "Spanish 1 AM" },
      { names: ["Kai Reed"], room: "Group A" },
    ];

    const rooms = reports.map(({ room }) => room);

    const { importId, saved, seen } = await addReports({
      grades: Object.fromEntries(rooms.map((room) => [room, ["7"]])),
      languages: Object.fromEntries(rooms.map((room) => [room, SPANISH])),
      reports,
      schoolId,
    });

    expect(seen.duolingo?.classes.map(({ key, students }) => [key, students])).toStrictEqual(
      reports.map(({ names, room }) => [room, names.length]),
    );

    const stored = await inSchools({ read: [schoolId] }, (client) =>
      client.query.schoolImports.findFirst({ where: { id: importId } }).then(foundRow),
    );

    const kept = openContent(stored.content).duolingo ?? [];

    expect(new Set(kept.flatMap((line) => Object.keys(line)))).toStrictEqual(
      new Set(["account", "language", "line", "name", "room"]),
    );

    expect(JSON.stringify(kept)).not.toMatch(/discardme|5352|1h 00m/u);
    expect(saved).toMatchObject({ data: { classes: 4, people: 6 }, status: "ready" });

    await expect(readLanguageClasses(schoolId)).resolves.toStrictEqual(
      reports
        .map(({ names, room }) => ({
          gradeKeys: ["7"],
          languages: ["en es"],
          name: room,
          students: names.toSorted((first, second) => first.localeCompare(second)),
        }))
        .toSorted((first, second) => first.name.localeCompare(second.name)),
    );

    await expect(changeSchool(undoImport, { importId, schoolId })).resolves.toMatchObject({
      status: "ready",
    });

    expect((await readSchool(schoolId)).classes).toHaveLength(0);
  });

  it("brings a class too young for a language without one, beside the others", async () => {
    const { schoolId } = await open("US");

    const { saved, seen } = await addReports({
      grades: { "Spanish 1": ["8"] },
      languages: { "4th Grade Spanish": null, "Spanish 1": SPANISH },
      reports: [
        { names: ["Mia Wong"], room: "4th Grade Spanish" },
        { names: ["Leo Park"], room: "Spanish 1" },
      ],
      schoolId,
    });

    expect(seen.duolingo?.classes.map(({ mayLearn }) => mayLearn)).toStrictEqual([false, true]);
    expect(saved).toMatchObject({ data: { classes: 2, people: 2 } });

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { languages: [], name: "4th Grade Spanish", students: ["Mia Wong"] },
      { languages: ["en es"], name: "Spanish 1", students: ["Leo Park"] },
    ]);
  });

  it("gives English where school is in English in what they read at home", async () => {
    const { schoolId } = await open("US");
    const reports = [{ language: "English", names: ["Mia Wong"], room: "ESL 3" }];

    const given = {
      grades: { "ESL 3": ["9"] },
      languages: { "ESL 3": { to: "en" } } as const,
      reports,
      schoolId,
    };

    expect((await addReports(given)).saved).toStrictEqual({
      reason: "whichReads",
      status: "refused",
    });

    const { saved, seen } = await addReports({
      ...given,
      languages: { "ESL 3": { reads: "pt", to: "en" } },
    });

    expect(seen.duolingo?.teaches).toBe("en");
    expect(saved.status).toBe("ready");

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { languages: ["pt en"], name: "ESL 3" },
    ]);

    // Nobody wrote the course yet, and the class already says what it learns, in its own school's words.
    const { titles } = await ready(askSchool(listClasses, { schoolId }));

    expect(Object.values(titles)).toStrictEqual(["English"]);
  });

  it("finds the classes that are there, and adds only who's new and the language that's missing", async () => {
    const { schoolId } = await open("US");
    const grades = { "Spanish 1": ["8"], "World 1": ["8"] };
    const names = ["Mia Wong", "Leo Park"];

    await addReports({
      grades,
      languages: { "Spanish 1": SPANISH, "World 1": null },
      reports: [
        { names, room: "Spanish 1" },
        { language: "French", names: ["Ana Lopez"], room: "World 1" },
      ],
      schoolId,
    });

    const { importId, saved, seen } = await addReports({
      languages: { "Spanish 1": null, "World 1": { to: "fr" } },
      reports: [
        { names: [...names, "Ben Ito"], room: "Spanish 1" },
        { language: "French", names: ["Ana Lopez"], room: "World 1" },
      ],
      schoolId,
    });

    expect(seen.doubts).toMatchObject({ classes: [], rows: [], samePerson: [] });

    expect(seen.duolingo?.classes).toMatchObject([
      { isHere: true, isLearning: true, newStudents: 1, students: 3 },
      { isHere: true, isLearning: false, newStudents: 0, students: 1 },
    ]);

    expect(saved).toMatchObject({ data: { classes: 0, people: 1 }, status: "ready" });

    const spanish = { languages: ["en es"], name: "Spanish 1" };

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { ...spanish, students: ["Ben Ito", "Leo Park", "Mia Wong"] },
      { languages: ["en fr"], name: "World 1", students: ["Ana Lopez"] },
    ]);

    await changeSchool(undoImport, { importId, schoolId });

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { ...spanish, students: ["Leo Park", "Mia Wong"] },
      { languages: [], name: "World 1", students: ["Ana Lopez"] },
    ]);
  });

  it("takes an account for a student: two of one name stay two, and one with two names is one", async () => {
    const { schoolId } = await open("US");

    const given = {
      grades: { West: ["8"], World: ["8"] },
      languages: { West: SPANISH, World: SPANISH },
      reports: [
        {
          names: [
            { account: "mia1", name: "Mia" },
            { account: "mia2", name: "Mia" },
            { account: "jo", name: "Jo Lin" },
          ],
          room: "World",
        },
        { names: [{ account: "jo", name: "Joseph Lin" }], room: "West" },
      ],
      schoolId,
    };

    const first = await addReports(given);

    // Whether both are one child is asked, and never settled by whoever reads the list.
    expect(first.seen.doubts.samePerson).toHaveLength(1);
    expect(first.saved).toMatchObject({ data: { people: 3 } });

    const classes = [
      { name: "West", students: ["Jo Lin"] },
      { name: "World", students: ["Jo Lin", "Mia", "Mia"] },
    ];

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject(classes);

    // The same report again brings nobody, and asks nothing.
    const again = await addReports({ ...given, languages: { West: null, World: null } });

    expect(again.seen.doubts.samePerson).toStrictEqual([]);
    expect(again.saved).toMatchObject({ data: { people: 0 } });
    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject(classes);
  });

  it("keeps a class's own language once more of it learn another", async () => {
    const { schoolId } = await open("US");

    await addReports({
      grades: { World: ["8"] },
      languages: { World: SPANISH, "World · French": { to: "fr" } },
      reports: [{ names: ["Mia Wong", "Leo Park", french("Sam Smith")], room: "World" }],
      schoolId,
    });

    await addReports({
      languages: { World: null, "World · French": null },
      reports: [
        {
          names: [french("Sam Smith"), french("Ana Lopez"), french("Ben Ito"), "Mia Wong"],
          room: "World",
        },
      ],
      schoolId,
    });

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { languages: ["en es"], name: "World", students: ["Leo Park", "Mia Wong"] },
      {
        languages: ["en fr"],
        name: "World · French",
        students: ["Ana Lopez", "Ben Ito", "Sam Smith"],
      },
    ]);
  });

  it("brings a student once when two lists are saved at the same moment", async () => {
    const { schoolId } = await open("US");
    const grades = { "Spanish 1": ["8"] };

    await addReports({
      grades,
      languages: { "Spanish 1": SPANISH },
      reports: [{ names: ["Mia Wong"], room: "Spanish 1" }],
      schoolId,
    });

    const reports = [{ names: ["Mia Wong", "Leo Park"], room: "Spanish 1" }];
    const one = await bringReports(schoolId, reports);
    const other = await bringReports(schoolId, reports);

    await Promise.all(
      [one, other].map((importId) =>
        changeSchool(saveImport, { importId, languages: { "Spanish 1": null }, schoolId }),
      ),
    );

    await expect(readLanguageClasses(schoolId)).resolves.toMatchObject([
      { name: "Spanish 1", students: ["Leo Park", "Mia Wong"] },
    ]);
  });

  it("lets go of what an account called itself once a teacher alone said whose it is", async () => {
    const { schoolId } = await makeTeacherAlone();
    const importId = await bringReports(schoolId, [{ names: ["MiaWong2010"], room: "8A" }]);

    const read = () =>
      inSchools({ read: [schoolId] }, (client) =>
        client.query.schoolImports.findFirst({ where: { id: importId } }).then(foundRow),
      ).then(({ content }) => JSON.stringify(openContent(content)));

    await expect(read()).resolves.toContain("MiaWong2010");

    const rows = { "duolingo.0": { name: "Mia" } };
    await changeSchool(answerImport, { answers: { rows }, importId, schoolId });

    await expect(
      changeSchool(saveImport, { importId, languages: { "8A": SPANISH }, schoolId }),
    ).resolves.toMatchObject({ data: { people: 1 }, status: "ready" });

    await expect(read()).resolves.not.toContain("MiaWong2010");
  });

  it("lets the office finish what it brought", async () => {
    const { schoolId } = await open("US");

    await workInSchool(schoolId, ({ db: client }) =>
      client
        .update(tables.schoolRoles)
        .set({ role: "office" })
        .where(eq(tables.schoolRoles.schoolId, schoolId)),
    );

    const { saved } = await addReports({
      grades: { "Spanish 1": ["8"] },
      languages: { "Spanish 1": SPANISH },
      reports: [{ names: ["Mia Wong"], room: "Spanish 1" }],
      schoolId,
    });

    expect(saved).toMatchObject({ data: { classes: 1, people: 1 }, status: "ready" });
  });
});
