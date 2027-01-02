/** Whom a column is about. A teacher's is the class's, unless the whole list is of staff. */
export type HeadingPerson = "father" | "guardian" | "mother" | "person" | "teacher";

export type HeadingMeaning =
  | "address"
  | "birthDate"
  | "calledName"
  | "class"
  | "email"
  | "familyName"
  | "givenName"
  | "grade"
  | "language"
  | "name"
  | "nameFamilyFirst"
  | "officialNumber"
  | "phone"
  | "relation"
  | "role"
  | "rollNumber"
  | "shift"
  | "status"
  | "subject";

/** Words a heading may hold and that change nothing. */
type Filler = "filler";

/** An address only whoever studies or works there gets, so it's never their family's. */
type OwnEmail = "ownEmail";

/**
 * As people write them at the top of a column, with no accents, in the app's languages. One that's also somebody's
 * name goes in `ALSO_NAMES` too (`find-tables.ts`), or a list loses them.
 */
const WORDS: Record<Filler | HeadingMeaning | HeadingPerson | OwnEmail, string> = {
  address:
    "endereco, endereco completo, logradouro, rua, avenida, bairro, cep, cidade, municipio, complemento, uf, residencia, address, street, street address, home address, postal address, mailing address, address line, house number, town, city, zip, zip code, postcode, post code, postal code, apt, apartment, direccion, domicilio, calle, colonia, barrio, ciudad, localidad, codigo postal, cp, adresse, adresse postale, rue, ville, code postal, anschrift, wohnanschrift, strasse, straße, hausnummer, plz, postleitzahl, ort, wohnort, indirizzo, via, citta, cap, comune, provincia, adres, ulica, kod pocztowy, miasto, miejscowosc, adresi, ev adresi, mahalle, ilce, sehir, posta kodu, 住所, 郵便番号, 주소, 우편번호",
  birthDate:
    "nascimento, data nasc, dt nasc, nasc, dn, birth, birthday, birthdate, dob, d o b, nacimiento, nac, fec nac, f nac, naissance, ne le, nee le, geburtsdatum, geburtstag, geb, geb dat, nascita, urodzenia, dogum, 生年月日, 誕生日, 생년월일, 생일",
  calledName:
    "nickname, preferred name, preferred first name, known as, nome social, apelido, apodo, rufname, nom d usage, soprannome, takma ad, 通称",
  class:
    "turma, turmas, class, classes, klassen, clases, grupos, groups, classi, klasy, sinif, siniflar, class name, class, classe, klasse, clase, grupo, group, reg, reg group, reg form, registration group, tutor group, form, homeroom, section, seccion, secao, paralelo, division, klasa, oddzial, sube, クラス, 組, 학급, 반",
  email:
    "email, e mail, mail, email address, e mail address, correo, correo electronico, courriel, adresse mail, endereco eletronico, endereco de email, endereco de e mail, direccion de correo, direccion de correo electronico, adresse email, adresse e mail, email adresse, e mail adresse, adresse electronique, indirizzo email, indirizzo e mail, adres email, adres e mail, eposta, e posta, eposta adresi, e posta adresi, メール, メールアドレス, 이메일",
  familyName:
    "sobrenome, ultimo nome, surname, last name, family name, apellidos, apellido, apellido paterno, apellido materno, primer apellido, segundo apellido, paterno, materno, nom de famille, nachname, familienname, zuname, cognome, nazwisko, soyad, soyadi, 姓, 성",
  father: "pai, father, dad, padre, papa, pere, vater, vaters, ojciec, ojca, baba, 父, 아버지",
  filler:
    "de, do, da, dos, das, del, la, las, el, los, of, the, du, des, le, les, di, della, der, die, das, s, a, as, os, o, e, y, and, or, ou, und, et, i, ve, completo, completa, full, complete, complet, vollstandiger, data, dt, date, fecha, fec, datum, tarihi, contact, contato, contatos, contacto, contactos, details, legal, principal, primary, main, home, work, casa, residencial, trabalho, trabajo, comercial, current, atual, actual, dd, mm, aaaa, yyyy, yy, aa, jj, jjjj, tt, gg, emergency, emergencia, の",
  givenName:
    "first name, given name, given names, forename, forenames, middle name, middle names, primeiro nome, prenome, nome proprio, nombres, primer nombre, segundo nombre, nombre de pila, prenom, prenoms, vorname, vornamen, imie, imiona, 名",
  grade:
    "serie, ano, ano serie, serie ano, grade, grade level, year, year group, yr, level, nivel, grado, curso, anno, jahrgang, jahrgangsstufe, klassenstufe, stufe, niveau, annee, poziom, seviye, 学年, 학년",
  guardian:
    "responsavel, responsaveis, filiacao, guardian, guardians, parent, parents, parent carer, p g, carer, next of kin, tutor, tutora, padre o tutor, madre padre o tutor, acudiente, apoderado, apoderada, encargado, representante, responsable, tuteur, erziehungsberechtigte, erziehungsberechtigter, sorgeberechtigte, eltern, elternteil, genitore, genitori, tutore, opiekun, opiekuna, rodzic, rodzica, rodzice, veli, velisi, 保護者, 보호자, 학부모",
  language:
    "idioma, idioma em casa, language, home language, first language, native language, lengua materna, lingua materna, langue, langue maternelle, sprache, muttersprache, lingua, jezyk, dil, ana dili, 言語, 언어",
  mother:
    "mae, mother, mom, mum, madre, mama, mere, mutter, mutters, matka, matki, anne, 母, 어머니",
  name: "nome, name, names, nombre, nom, ad, adi, 氏名, 名前, 이름, 성명, 학생명, full name, nome completo, nombre completo, nome e sobrenome, first and last name, nombre y apellidos, nombres y apellidos, nome e cognome, prenom et nom, prenom nom, vorname nachname, vor und nachname, imie i nazwisko, ad soyad, adi soyadi",
  nameFamilyFirst:
    "last name first name, last first, last name first, surname forename, surname first name, apellidos y nombres, apellidos y nombre, apellido y nombre, apellidos nombre, apellidos nombres, cognome e nome, cognome nome, nom et prenom, nom prenom, nom prenoms, nachname vorname, name vorname, nazwisko i imie, nazwisko imie",
  officialNumber:
    "matricula, no matricula, numero de matricula, student id, id, id number, student number, upn, uln, adno, admission number, admission no, ra, rm, cpf, curp, inep, codigo inep, cod inep, id inep, nis, identificacao unica, legajo, dni, documento, state id, ssid, registro, numero de registro, codigo, cod, code, codice fiscale, pesel, tc, tc no, tc kimlik, tc kimlik no, kimlik no, okul no, schulernummer, ine, 学籍番号, 학번",
  ownEmail:
    "institutional email, school email, college email, university email, academic email, institutional e mail, school e mail, college e mail, university e mail, email institucional, e mail institucional, email academico, e mail academico, email universitario, e mail universitario, correo institucional, correo universitario, correo academico, correo electronico institucional, email institutionnel, e mail institutionnel, adresse universitaire, mail universitaire, hochschul email, hochschul e mail, uni email, uni e mail, schul email, schul e mail, email istituzionale, e mail istituzionale, email uczelniany, e mail uczelniany, adres uczelniany, email szkolny, kurumsal email, kurumsal e posta, kurumsal eposta, universite e posta, okul e posta, 学校メール, 大学メール, 学内メール, 학교이메일, 대학이메일",
  person:
    "aluno, aluna, alunos, alunas, estudante, estudantes, student, students, pupil, pupils, learner, learners, child, children, crianca, criancas, alumno, alumna, alumnos, alumnas, nino, nina, estudiante, estudiantes, eleve, eleves, enfant, schuler, schulerin, kind, alunno, alunna, alunni, studente, studenti, uczen, uczennica, ucznia, dziecko, ogrenci, 児童, 生徒, 学生, 園児, 학생",
  phone:
    "telefone, telefones, tel, fone, celular, cel, phone, phones, mobile, mob, cell, cell phone, cellphone, telephone, telefono, telefonos, movil, whatsapp, zap, handy, telefon, telefonu, mobil, portable, cellulare, komorka, cep telefonu, gsm, 電話, 携帯, 携帯電話, 電話番号, 전화, 전화번호, 휴대폰, 연락처, 連絡先",
  relation:
    "parentesco, grau de parentesco, relationship, relation, relation to student, vinculo, lien, lien de parente, beziehung, verwandtschaft, parentela, pokrewienstwo, yakinlik, 続柄, 관계",
  role: "cargo, funcao, role, position, job title, job, puesto, rol, fonction, poste, funktion, rolle, ruolo, stanowisko, gorev, gorevi, tipo, type, perfil, user type, 職名, 役職, 직위",
  rollNumber:
    "no, n, nº, nro, num, number, numero, nr, lp, roll no, roll number, roll, n chamada, numero de chamada, chamada, no lista, numero de lista, lista, sira, sira no, 番号, 出席番号, 번호",
  shift: "turno, periodo, shift, jornada, schicht, zmiana, vardiya",
  status:
    "situacao, situacao da matricula, status, enrollment status, enrolment status, student status, status da matricula, estatus, situacion, statut, stato, durum, 状態, 상태",
  subject:
    "disciplina, disciplinas, componente curricular, materia, materias, subject, subjects, asignatura, asignaturas, matiere, matieres, fach, facher, materie, przedmiot, przedmioty, ders, dersler, brans, 教科, 科目, 과목",
  teacher:
    "professor, professora, professores, professor regente, regente, teacher, teachers, class teacher, form tutor, form teacher, homeroom teacher, docente, docentes, maestro, maestra, maestros, profesor, profesora, profesores, enseignant, enseignante, professeur, professeurs, lehrer, lehrerin, lehrkraft, klassenlehrer, insegnante, insegnanti, nauczyciel, nauczyciele, wychowawca, ogretmen, ogretmenler, funcionario, funcionarios, equipe, staff, employee, employees, personal, personnel, colaboradores, mitarbeiter, 担任, 教師, 先生, 教職員, 교사, 담임",
};

type Meaning = keyof typeof WORDS;

const MEANINGS = Object.keys(WORDS).filter((meaning): meaning is Meaning => meaning in WORDS);

export const HEADING_WORDS: ReadonlyMap<string, Meaning> = new Map(
  MEANINGS.flatMap((meaning) =>
    WORDS[meaning].split(",").map((word) => [word.trim(), meaning] as const),
  ),
);

export const LONGEST_HEADING = Math.max(
  ...[...HEADING_WORDS.keys()].map((word) => word.split(" ").length),
);

export function isHeadingPerson(meaning: Meaning): meaning is HeadingPerson {
  return ["father", "guardian", "mother", "person", "teacher"].includes(meaning);
}
