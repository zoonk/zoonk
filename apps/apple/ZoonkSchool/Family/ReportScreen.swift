import SwiftUI
import ZoonkSchoolsAPI

/// How a child is doing, for a tired parent to read or hear: the year once it's shared, and the
/// newest term.
struct ReportPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { ReportScreen(child: $0) } }
}

private struct ReportScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let child: FamilyChild

  var body: some View {
    let details = dependencies.family.child(child.id)
    let title = String(
      localized: "How \(child.name) is doing", table: "Family",
      comment: "The title of a family's page with how their child is doing at school.")

    Group {
      switch details.state {
      case .loaded(let known):
        if let report = known.report {
          ReportRows(report: report, title: title, child: child)
        } else {
          PageNotFound()
        }
      case .failed: PageNotRead(details)
      case .empty, .idle, .loading: PageLoading()
      }
    }
    .loads(details)
    .barTitleAfterHero(title)
  }
}

private typealias ReportSubject = ZoonkSchoolsAPI.Components.Schemas.SharedSubject

private struct ReportRows: View {
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions

  let report: SharedReport
  let title: String
  let child: FamilyChild

  private var student: SharedReport.Student? { report.paper.students.first }

  var body: some View {
    let term = report.terms.first
    let subjects = term?.subjects ?? []
    let heard = subjects.compactMap(report.said(of:))

    ZoonkList {
      Section {
        TitleBlock {
          PageHeader(title) {
            if let first = heard.first {
              ReadAloudButton(language: first.language, lines: heard.map(\.words))
            }
          }
        } about: {
          SchoolLine(
            school: sessions.current?.who.schools.first { $0.id == child.schoolId },
            className: child.className)
        }
      }

      if let student { YearRows(report: report, student: student) }

      if let term {
        Section {
          ForEach(subjects, id: \.id) { subject in
            SubjectReport(report: report, subject: subject, said: report.said(of: subject))
              .listRowSeparator(.hidden)
              .followsBlock()
              .listBlock()
          }
        } header: {
          TermHeading(report: report, term: term)
        }
      }

      if let home = report.atHome {
        Section {
          VStack(alignment: .leading, spacing: 8) {
            Text(verbatim: home._do).typeStyle(.reading).writtenIn(home.language)
            Text(verbatim: home.ask).typeStyle(.reading.weight(.medium)).writtenIn(home.language)
          }
          .fixedSize(horizontal: false, vertical: true)
          .listBlock()
        } header: {
          SectionTitle(Text("At home", tableName: "Family"))
        }
      }

      ForEach(report.terms.dropFirst(), id: \.key) {
        TermMarks(report: report, term: $0, saysPass: false) { EmptyView() }
      }

      if !report.tests.isEmpty {
        Section {
          ForEach(report.tests, id: \.assignmentId) { SharedTestRow(test: $0) }
        } header: {
          SectionTitle(Text("Tests", tableName: "Family"))
        }
      }

      if term != nil {
        Section {
          // What the school calls it, in the school's language.
          let paper = report.paper.words.reportCard

          Button {
            router.open(
              ReportCardPage(childID: child.id, childName: child.name, title: paper))
          } label: {
            ListRow(paper) { RowSymbol("doc.text") }
              .disclosureChevron()
          }
          .tint(.primary)
        }
      }
    }
  }
}

/// How a test went, and a press away what they got of each skill it asked.
private struct SharedTestRow: View {
  @State private var isOpen = false

  let test: ZoonkSchoolsAPI.Components.Schemas.SharedTest

  var body: some View {
    if test.skills.contains(where: { $0.skill != nil }) {
      FoldButton(isOpen: $isOpen) { row }

      if isOpen {
        VStack(spacing: 10) {
          ForEach(test.skills.indices, id: \.self) { SkillLine(got: test.skills[$0]) }
        }
        .padding(.leading, 16)
        .rowInsets(.top, 4)
        .listRowSeparator(.hidden, edges: .top)
      }
    } else {
      row
    }
  }

  private var row: some View {
    ListRow(test.title) {
      EmptyView()
    } trailing: {
      Text(
        "\(schoolNumber(test.points)) of \(schoolNumber(test.outOf))", tableName: "Family",
        comment: "A test's points, of how many.")
    }
  }
}

private struct SkillLine: View {
  let got: ZoonkSchoolsAPI.Components.Schemas.SkillPoints

  var body: some View {
    HStack(alignment: .firstTextBaseline, spacing: 16) {
      name.typeStyle(.note)
      Spacer(minLength: 0)
      Text(verbatim: "\(schoolNumber(got.points))/\(schoolNumber(got.outOf))")
        .typeStyle(.data)
    }
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .combine)
  }

  private var name: Text {
    got.skill.map { Text(withSigns: $0.value1.name) }
      ?? Text(
        "Other questions", tableName: "Study",
        comment: "Over a test's questions that don't belong to any skill.")
  }
}

/// The term these marks are from, and what the place asks to pass.
struct TermHeading: View {
  let report: SharedReport
  let term: ZoonkSchoolsAPI.Components.Schemas.SharedTerm
  /// Earlier terms are under one that said it.
  var saysPass = true

  var body: some View {
    let name = SchoolSubject.name(term.name.additionalProperties, in: report.paper.languages)

    SectionTitle(Text(verbatim: name)) {
      if saysPass, let pass = report.scale?.value1.passMark {
        Text(
          "\(Text(verbatim: report.paper.words.passMark)) \(Text(verbatim: pass).foregroundStyle(Color(.foreground)))"
        )
        .typeStyle(.meta)
      }
    }
  }
}

/// One term's marks, a subject to a row, then `more`. Only `more` where a term has no mark for a whole
/// subject.
struct TermMarks<More: View>: View {
  let report: SharedReport
  let term: ZoonkSchoolsAPI.Components.Schemas.SharedTerm
  var saysPass = true
  @ViewBuilder let more: More

  var body: some View {
    let marked = term.subjects.compactMap { subject in
      subject.value.flatMap { value in
        report.paper.scales.additionalProperties[subject.gradeKey]
          .flatMap { MarkScale($0).show(value, locale: .appLanguage) }
      }
      .map { (subject: subject, mark: $0) }
    }

    if marked.isEmpty {
      Section { more }
    } else {
      Section {
        ForEach(marked, id: \.subject.id) { one in
          ListRow(
            SchoolSubject.name(one.subject.name.additionalProperties, in: report.paper.languages),
            valuePart: .declared
          ) {
            SubjectGlyph(subject: SchoolSubject.color(of: one.subject.key))
          } trailing: {
            MarkText(words: one.mark)
          }
        }
        more
      } header: {
        TermHeading(report: report, term: term, saysPass: saysPass)
      }
    }
  }
}

/// How the year ended, once the school shared it: the word for it, and what each subject added up
/// to.
private struct YearRows: View {
  let report: SharedReport
  let student: SharedReport.Student

  var body: some View {
    let words = report.paper.words
    let scale = report.scale.map { MarkScale($0.value1) }
    let marked = report.paper.subjects.compactMap { subject in
      student.subjects.first { $0.id == subject.id }?.year
        .flatMap { scale?.show($0, locale: .appLanguage) }
        .map { (subject: subject, mark: $0) }
    }
    let ended = student.ended(in: words)

    if ended != nil || !marked.isEmpty {
      Section {
        if let ended {
          Text(verbatim: ended).typeStyle(.stepHeading).listRowSeparator(.hidden).listBlock()
        }

        ForEach(marked, id: \.subject.id) { one in
          ListRow(
            SchoolSubject.name(one.subject.name.additionalProperties, in: report.paper.languages)
          ) {
            SubjectGlyph(subject: SchoolSubject.color(of: one.subject.key))
          } trailing: {
            MarkText(words: one.mark)
          }
        }
      } header: {
        SectionTitle(Text(verbatim: words.year))
      }
    }
  }
}

private struct SubjectReport: View {
  let report: SharedReport
  let subject: ReportSubject
  let said: TeacherWords?

  var body: some View {
    let scale = report.paper.scales.additionalProperties[subject.gradeKey].map(MarkScale.init)
    let habits = report.paper.habitScales.additionalProperties[subject.gradeKey]
      .map(MarkScale.init)
    // Each skill and habit has a level of its own, which no result says.
    let levels = subject.parts.compactMap { part -> (id: String, title: String, mark: String?)? in
      guard part.weight == 0, let value = part.cell.value.flatMap(MarkValue.init) else {
        return nil
      }

      return (
        part.id, part.title,
        (part.kind == .habit ? habits : scale)?.show(value, locale: .appLanguage)
      )
    }

    VStack(alignment: .leading, spacing: 10) {
      if let said { TeachersWords(words: said.words, language: said.language) }

      if let share = subject.value.flatMap({ scale?.share(of: $0) }) {
        Meter(value: share, height: 8).accessibilityHidden(true)
      }

      AccessibilityStack(spacing: 16) {
        SubjectName(
          name: SchoolSubject.name(
            subject.name.additionalProperties, in: report.paper.languages), subjectKey: subject.key
        )
        .frame(maxWidth: .infinity, alignment: .leading)

        if let mark = subject.value.flatMap({ scale?.show($0, locale: .appLanguage) }) {
          MarkText(words: mark)
        }
      }
      .accessibilityElement(children: .combine)

      ForEach(levels, id: \.id) { level in
        AccessibilityStack(alignment: .firstTextBaseline, spacing: 16) {
          Text(withSigns: level.title)
            .typeStyle(.body)
            .frame(maxWidth: .infinity, alignment: .leading)
          if let mark = level.mark { MarkText(words: mark) }
        }
        .accessibilityElement(children: .combine)
      }
    }
  }
}

private struct MarkText: View {
  let words: String

  var body: some View {
    Text(verbatim: words)
      .typeStyle(.rowTitle.monospacedDigit())
      .foregroundStyle(Color(.foreground))
  }
}

extension SharedReport {
  fileprivate typealias Student =
    ZoonkSchoolsAPI.Components.Schemas.PaperFacts.StudentsPayloadPayload

  /// What the teacher wrote of a subject this term.
  fileprivate func said(of subject: ReportSubject) -> TeacherWords? {
    let told = words.first { $0.termKey == terms.first?.key }

    return TeacherWords(
      comment: subject.comment, writtenIn: paper.language, subjectKey: subject.key,
      translated: (told?.lines ?? []).map {
        .init(original: $0.original, subjectKey: $0.subjectKey, words: $0.words)
      }, into: told?.writtenIn)
  }
}

extension SharedReport.Student {
  /// Nil where only credits count, or this build has no word for it.
  fileprivate func ended(in words: ZoonkSchoolsAPI.Components.Schemas.PlaceWords) -> String? {
    switch outcome {
    case .failed: words.stays
    case .passed: words.passed
    case .passedByCouncil: words.passedByCouncil
    case .plan: words.plan
    case .recovery: words.recovery
    case .credits, .unrecognized, nil: nil
    }
  }
}
