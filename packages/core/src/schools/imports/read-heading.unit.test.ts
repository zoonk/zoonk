import { describe, expect, it } from "vitest";
import { readHeading } from "./read-heading";

function read(heading: string): string | null {
  const column = readHeading(heading);
  return column && `${column.of}.${column.what}${column.nth > 1 ? column.nth : ""}`;
}

describe("a column's heading", () => {
  it.each([
    ["Nome do(a) aluno(a)", "person.name"],
    ["Nome da Mãe", "mother.name"],
    ["Tel. Responsável 2", "guardian.phone2"],
    ["1º Responsável", "guardian.name"],
    ["Data de Nascimento (dd/mm/aaaa)", "person.birthDate"],
    ["DT_NASC", "person.birthDate"],
    ["Nº", "person.rollNumber"],
    ["Nome da turma", "person.class"],
    ["Ano/Turma", "person.class"],
    ["Apellido Paterno", "person.familyName"],
    ["Nombre(s)", "person.name"],
    ["Apellidos y Nombres", "person.nameFamilyFirst"],
    ["Fec. Nac.", "person.birthDate"],
    ["Correo electrónico del tutor", "guardian.email"],
    ["Last Name, First Name", "person.nameFamilyFirst"],
    ["D.O.B.", "person.birthDate"],
    ["Parent/Guardian 1 Cell Phone Number", "guardian.phone"],
    ["Mother's Email Address", "mother.email"],
    ["Student ID#", "person.officialNumber"],
    ["Class Teacher", "teacher.name"],
    ["Reg Group", "person.class"],
    ["Imię i nazwisko ucznia", "person.name"],
    ["Geb.-Datum", "person.birthDate"],
    ["Öğrenci No", "person.rollNumber"],
    ["保護者氏名", "guardian.name"],
    ["生徒の電話番号", "person.phone"],
    ["학생 이름", "person.name"],
    ["Endereço do aluno", "person.address"],
    ["CEP", "person.address"],
    ["Endereço eletrônico", "person.email"],
    ["Endereço da mãe", "mother.address"],
    ["Home Address", "person.address"],
    ["Address Line 2", "person.address2"],
    ["Código postal", "person.address"],
    ["E-Mail-Adresse der Mutter", "mother.email"],
    ["住所", "person.address"],
  ])("%s", (heading, meaning) => {
    expect(read(heading)).toBe(meaning);
  });

  it.each([
    "Nome da escola",
    "School address book",
    "Ano letivo",
    "Blood type",
    "Mãe / Pai",
    "Cidade de nascimento",
    "City of birth",
    "School address",
    "Maya Singh",
    "",
  ])("leaves out %s", (heading) => {
    expect(read(heading)).toBeNull();
  });
});
