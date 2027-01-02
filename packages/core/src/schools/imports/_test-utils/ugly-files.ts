import { writePdf } from "./write-pdf";
import { excelDate, writeWorkbook } from "./write-workbook";

const XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

type UglyFile = { bytes: Uint8Array; name: string; type: string };

/**
 * Everyone here is made up. An export of an old system: accents in Windows' alphabet, a
 * grade apart from its homeroom, someone who left, someone typed twice, and a total.
 */
export const UNITED_STATES: UglyFile = {
  bytes: Buffer.from(
    [
      "Riverbend School,,,,,,,,,,",
      "Student Roster,,,Printed 08/28/2026 7:14 AM,,,,,,,",
      ",,,,,,,,,,",
      'Student Name,Student ID#,Grade Level,Homeroom,DOB,Enrollment Status,"Parent/Guardian 1","P/G 1 Relationship",Parent/Guardian 1 Cell Phone,Parent/Guardian 2,Bus Route',
      '"SINGH, Maya",10021,3,3A,4/9/2018,Active,Priya Singh,Mother,(503) 555-0123,,12',
      '"SINGH, Maya J.",,3,3A,,Active,Priya Singh,Mother,503.555.0123,,12',
      '"SINGH, Arjun",10044,6,6A,11/30/2015,Active,Priya Singh,Mother,(503) 555-0123,,12',
      '"VANCE, Leonard (Leo)",10102,8,8B,2/17/2013,Active,Tom Vance,Father,503-555-0147 / 503-555-0148,Renée Vance,',
      '"OKAFOR, Chidi",10110,KG,K-1,7/2/2021,Active,,,,,7',
      '"NOVAK, Ella",10137,6,6A,13/45/2015,Active,Petr Novak,Father,555-0199,,7',
      '"REYES, Camila",10140,6,6A,1/25/2015,Withdrawn,Elena Reyes,Mother,(503) 555-0160,,',
      "Total Students: 7,,,,,,,,,,",
    ].join("\r\n"),
    "latin1",
  ),
  name: "roster.csv",
  type: "text/csv",
};

const heading = [
  "Nº",
  "Nome do Aluno",
  "Dt. Nasc.",
  "Cód. INEP",
  "Filiação 1",
  "Tel. Mãe",
  "Nome da Mãe",
  "Situação",
  "Religião",
];

/** A class on each sheet with the school's name merged on top, dates typed in three ways, and accents Excel broke. */
export const BRAZIL: UglyFile = {
  bytes: writeWorkbook([
    {
      merged: ["A1:I1", "A2:I2", "A3:I3"],
      name: "6A",
      rows: [
        ["ESCOLA JARDIM DAS ÁGUAS"],
        ["RELAÇÃO DE ALUNOS - ANO LETIVO 2027"],
        ["Turma: 6º ANO A   Turno: MATUTINO   Professora: Marina Alves"],
        heading,
        [
          1,
          "MARIA EDUARDA DOS SANTOS ALBUQUERQUE",
          excelDate("2015-03-09"),
          { format: "000000000000", value: 12_345_678 },
          null,
          "(71) 99812-3456 / (71) 3321-4567",
          "JOANA DOS SANTOS",
          "Matriculado",
          "Católica",
        ],
        [
          2,
          "JosÃ© ConceiÃ§Ã£o de Lima",
          "25/11/2014",
          "000012345679",
          null,
          "71 99765-4321",
          "Rosa de Lima",
          "Matriculado",
          "-",
        ],
        [
          3,
          "EDUARDA LIMA",
          "2 de fevereiro de 2015",
          "000012345680",
          null,
          "",
          "ANA LIMA",
          "Matriculado",
        ],
        ["4", "PEDRO ROCHA", "08/08/2015", "", null, "", "", "Transferido"],
        ["Total de alunos: 4"],
      ],
    },
    {
      merged: ["A1:I1", "A3:I3"],
      name: "Girassol",
      rows: [
        ["ESCOLA JARDIM DAS ÁGUAS"],
        [],
        ["Turma: Girassol   Turno: TARDE"],
        heading,
        [
          1,
          "JOÃO DOS SANTOS ALBUQUERQUE",
          "14/05/2021",
          "",
          null,
          "71998123456",
          "Joana dos Santos",
          "Matriculado",
        ],
        [2, "Lu?s Carvalho", "02/01/2021", "", null, "", "Carla Carvalho", "Matriculado"],
        ["Total de alunos: 2"],
      ],
    },
    {
      name: "Professores",
      rows: [
        ["Nome", "E-mail", "Cargo", "Disciplina", "Turmas"],
        ["Marina Alves", "marina.alves@example.com", "Professora", "Matemática", "6º A"],
        ["Marina Alves", "marina.alves@example.com", "Professora", "Ciências", "6A; Girassol"],
        ["Rita Nunes", "rita.nunes@example.com", "Secretária escolar", "", ""],
        ["Caio Prado", "", "Merendeiro", "", ""],
      ],
    },
    { hidden: true, name: "senhas", rows: [["Nome"], ["ninguém"]] },
  ]),
  name: "relacao-alunos.xlsx",
  type: XLSX,
};

/** A web page saved as .xls, with a heading in two lines and the family names first. */
export const MEXICO: UglyFile = {
  bytes: Buffer.from(
    `<html><head><meta charset="utf-8"></head><body><h3>COLEGIO LAS ACACIAS</h3>
<table><tr><td colspan="8">GRUPO: 2° B &nbsp; TURNO: VESPERTINO</td></tr>
<tr><th rowspan="2">No. Lista</th><th colspan="3">Alumno</th><th rowspan="2">CURP</th><th rowspan="2">Fecha de Nac.</th><th colspan="2">Tutor</th></tr>
<tr><th>Apellido Paterno</th><th>Apellido Materno</th><th>Nombre(s)</th><th>Nombre</th><th>Teléfono</th></tr>
<tr><td>1</td><td>LÓPEZ</td><td>RAMÍREZ</td><td>ANA MARÍA</td><td>LORA190309MDFPMN01</td><td>09-mar-2019</td><td>LUIS LÓPEZ PEÑA</td><td>55 1234 5678 Y 55 8765 4321</td></tr>
<tr><td>2</td><td>DE LA CRUZ</td><td>HERNÁNDEZ</td><td>JOSÉ</td><td></td><td>12/04/2019</td><td>MARÍA HERNÁNDEZ SOTO</td><td></td></tr>
<tr><td>3</td><td>PÉREZ</td><td></td><td></td><td></td><td>30/04/2019</td><td></td><td></td></tr>
<tr><td colspan="8">Total: 3</td></tr></table></body></html>`,
  ),
  name: "lista_2B.xls",
  type: "application/vnd.ms-excel",
};

const COLUMN_AT = ["40", "200", "270", "350", "420"].map(Number);
const LINE = 15;
const FIRST_LINE = 95;

/** `wrapped` is a name's second half, printed close under the first. */
function printTable(rows: string[][], wrapped: { text: string; under: number }[] = []) {
  const [left = 0] = COLUMN_AT;

  return [
    ...rows.flatMap((cells, line) =>
      cells.flatMap((text, index) =>
        text ? [{ text, x: COLUMN_AT[index] ?? 0, y: FIRST_LINE + line * LINE }] : [],
      ),
    ),
    ...wrapped.map(({ text, under }) => ({ text, x: left, y: FIRST_LINE + under * LINE + 10 })),
  ];
}

const PUPILS = ["Pupil Name", "Reg Group", "UPN", "Date of Birth", "Contact Tel"];

/** A report printed to PDF: no lines, the heading again on each page, and a long name on two lines. */
export const ENGLAND: UglyFile = {
  bytes: writePdf([
    [
      { size: 14, text: "Oakfield Primary School", x: 40, y: 50 },
      { text: "Class: Year 4 Oak", x: 40, y: 70 },
      ...printTable(
        [
          PUPILS,
          ["Bailey, Amelia", "4 Oak", "A123456789012", "03/09/2017", "0113 496 0123"],
          ["Hughes, Tomos", "4 Oak", "B123456789012", "21/12/2017", "07400 123456"],
          ["Montgomery-Featherstonehaugh,", "4 Oak", "C123456789012", "05/06/2018"],
          [],
          ["Khan, Yusuf", "4 Oak", "D123456789012", "06/06/2018", "0113 496 0188"],
        ],
        [{ text: "Persephone", under: 3 }],
      ),
      { text: "Page 1 of 2", x: 270, y: 800 },
    ],
    [
      ...printTable([
        PUPILS,
        ["Khan, Yusuf", "5 Elm", "E123456789012", "06/07/2016"],
        ["Wright, Isla", "5 Elm", "F123456789012", "12/11/2016"],
      ]),
      { text: "Page 2 of 2", x: 270, y: 800 },
    ],
  ]),
  name: "class-lists.pdf",
  type: "application/pdf",
};

/** What Excel calls "Unicode text", with the families' and the children's columns in Turkish. */
export const TURKEY: UglyFile = {
  bytes: Buffer.concat([
    Buffer.from("fffe", "hex"),
    Buffer.from(
      [
        "Sıra No\tAdı\tSoyadı\tSınıf\tDoğum Tarihi\tVeli Adı Soyadı\tVeli Telefonu\tKan Grubu",
        "1\tİPEK\tIŞIK\t5/A\t9.3.2016\tAyşe Işık\t0532 123 45 67\tA+",
        "2\tDeniz\tÇelik\t5/A\t1.12.2015\tMurat Çelik\t0532 765 43 21\t0+",
        "3\tCan\tÇelik\t7/B\t1.12.2013\tMurat Çelik\t0532 765 43 21\t0+",
        "Toplam\t3",
      ].join("\r\n"),
      "utf16le",
    ),
  ]),
  name: "ogrenci-listesi.txt",
  type: "text/plain",
};
