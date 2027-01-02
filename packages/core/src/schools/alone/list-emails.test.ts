import { foundRow } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import {
  type TeacherAlone,
  admitTeacherAlone,
  makeTeacherAlone,
} from "../_test-utils/teacher-alone";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { unseal } from "../access/seal";
import { bring } from "../imports/_test-utils/bring";
import { listStudentEmails } from "../imports/_test-utils/list-student-emails";
import { answerImport, saveImport } from "../imports/import-capabilities";
import { seeImport } from "../imports/see-import";

vi.mock("@zoonk/auth", () => import("../../../../auth/src/testing"));

const readEmails = ({ within }: TeacherAlone) => within(listStudentEmails);

const readContent = async ({ within }: TeacherAlone, id: string) => {
  const row = await within((client) =>
    client.query.schoolImports.findFirst({ where: { id } }).then(foundRow),
  );

  return unseal(row.content) ?? "";
};

describe("a list a teacher alone brings", { timeout: 60_000 }, () => {
  it("gives the students who may log in their own emails, and nobody else's stays", async () => {
    const alone = await makeTeacherAlone({ classes: [], place: "BR" });
    const { address, schoolId } = alone;
    await admitTeacherAlone(alone);

    const importId = await bring(
      schoolId,
      [
        "Nome,Turma,Email do aluno,Telefone,Nome da mãe,Email da mãe",
        "Ana Lima,9A,ana@gmail.com,(11) 98765-4321,Rosa Lima,rosa@mail.example",
        "Bia Reis,9A,lia@mail.example,,Lia Reis,lia@mail.example",
        `Caio Dias,9A,${address("rita")},,,`,
        "Davi Luz,7B,davi@gmail.com,,,",
      ].join("\n"),
    );

    await expect(readContent(alone, importId)).resolves.not.toMatch(/rosa|lia@|98765|Lima/iu);

    await ready(changeSchool(saveImport, { importId, schoolId }));

    await expect(readEmails(alone)).resolves.toStrictEqual(["Ana ana@gmail.com"]);
    await expect(readContent(alone, importId)).resolves.not.toContain("@");

    await expect(
      alone.within((client) =>
        client.query.contacts.findFirst({ where: { address: "rosa@mail.example" } }),
      ),
    ).resolves.toBeUndefined();
  });

  it("asks whose a column that only says email is, and keeps none of a family's", async () => {
    const alone = await makeTeacherAlone({ classes: [], place: "BR" });
    const { schoolId } = alone;
    await admitTeacherAlone(alone);
    const importId = await bring(schoolId, "Nome,Turma,Email\nAna Lima,9A,casa@gmail.com");

    await ready(changeSchool(answerImport, { answers: { emails: "family" }, importId, schoolId }));
    await ready(changeSchool(saveImport, { importId, schoolId }));

    await expect(readEmails(alone)).resolves.toStrictEqual([]);
    await expect(readContent(alone, importId)).resolves.not.toContain("@");
  });

  it("asks what they teach, and gives the classes it makes that and nothing else", async () => {
    const { schoolId, within } = await makeTeacherAlone({ classes: [], place: "BR" });
    const importId = await bring(schoolId, "Nome,Turma\nAna Lima,9A\nDavi Luz,7B");

    const readOffered = async () => {
      const seen = await ready(askSchool(seeImport, { importId, schoolId }));
      return seen?.doubts.teaches.map(({ key }) => key) ?? [];
    };

    await expect(readOffered()).resolves.toStrictEqual(expect.arrayContaining(["math", "science"]));

    await ready(
      changeSchool(answerImport, { answers: { teaches: ["science"] }, importId, schoolId }),
    );

    await expect(readOffered()).resolves.toStrictEqual([]);

    await ready(changeSchool(saveImport, { importId, schoolId }));

    const subjects = await within((client) =>
      client.query.classSubjects.findMany({
        columns: { subjectKey: true },
        with: { schoolClass: { columns: { name: true } } },
      }),
    );

    expect(
      subjects.map(({ schoolClass, subjectKey }) => `${schoolClass.name} ${subjectKey}`).toSorted(),
    ).toStrictEqual(["7B science", "9A science"]);
  });

  it("keeps no email before we approve the teacher, and the same list brings it after", async () => {
    const alone = await makeTeacherAlone({ classes: [], place: "BR" });
    const { schoolId } = alone;
    const list = "Nome,Turma,Email do aluno\nAna Lima,9A,ana@gmail.com";
    const importId = await bring(schoolId, list);

    await expect(readContent(alone, importId)).resolves.not.toContain("@");

    await ready(changeSchool(saveImport, { importId, schoolId }));

    await expect(readEmails(alone)).resolves.toStrictEqual([]);

    await admitTeacherAlone(alone);
    const again = await bring(schoolId, list);
    await ready(changeSchool(saveImport, { importId: again, schoolId }));

    await expect(readEmails(alone)).resolves.toStrictEqual(["Ana ana@gmail.com"]);
  });
});
