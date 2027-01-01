import SwiftUI
import ZoonkSchoolsAPI

/// How a child is doing, for a tired parent to read or hear: each subject of the newest term, what to
/// do at home, and the rest by its picture. Grades once they're shared, and from the first day what
/// teachers wrote and the days at school.
struct ReportPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { ReportScreen(child: $0) } }

  static func title(of child: FamilyChild) -> String {
    String(
      localized: "How \(child.name) is doing", table: "Family",
      comment: "The title of a family's page with how their child is doing at school.")
  }
}

private struct ReportScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let child: FamilyChild

  var body: some View {
    let details = dependencies.family.child(child.id)

    Group {
      switch details.state {
      case .loaded(let known): ReportRows(details: known, child: child)
      case .failed: PageNotRead(details)
      case .empty, .idle, .loading: PageLoading()
      }
    }
    .loads(details)
    .barTitleAfterHero(ReportPage.title(of: child))
  }
}

private typealias ReportSubject = ZoonkSchoolsAPI.Components.Schemas.SharedSubject

private struct ReportRows: View {
  @Environment(SchoolRouter.self) private var router

  let details: ChildDetails
  let child: FamilyChild

  var body: some View {
    let report = details.report
    let term = report?.terms.first
    let heard = (term?.subjects ?? []).compactMap { report?.said(of: $0) }

    ZoonkList {
      Section {
        PageHeader(ReportPage.title(of: child)) {
          if let first = heard.first {
            ReadAloudButton(language: first.language, lines: heard.map(\.words))
          }
        }
        .listBlock()
      }

      if let report {
        if let student = report.paper.students.first { YearRows(report: report, student: student) }

        if let term {
          Section {
            ForEach(term.subjects, id: \.id) { subject in
              SubjectReport(report: report, subject: subject, said: report.said(of: subject))
                .listRowSeparator(.hidden)
                .followsBlock()
                .listBlock()
            }
          } header: {
            TermHeading(report: report, term: term)
          }
        }

        if let home = report.atHome { Section { AtHome(home: home).listBlock() } }
      }

      if term == nil {
        // Before the school shared a grade, what there is stands right here.
        DaysAtSchool(read: details.days)
        if let tests = report?.tests, !tests.isEmpty { NewestTests(tests: tests) }
      }

      if !doors(beside: term).isEmpty || term != nil {
        Section { doors(term).listBlock() }
      }

      if let writing = details.writing { ShownPage(writing: writing, child: child) }
    }
  }

  private func doors(beside term: SchoolSchemas.SharedTerm?) -> [ReportPart] {
    ReportPart.allCases.filter { part in
      part.isThere(in: details) && (term != nil || (part != .days && part != .tests))
    }
  }

  private func doors(_ term: SchoolSchemas.SharedTerm?) -> some View {
    Doors {
      ForEach(doors(beside: term), id: \.self) { part in
        Door(String(localized: part.title), kind: part.picture) {
          router.show(sheet: ReportPartPage(childID: child.id, part: part))
        }
      }
      if let report = details.report, term != nil {
        // What the school calls it, in the school's language.
        let paper = report.paper.words.reportCard
        Door(paper, kind: .reportCard) {
          router.open(ReportCardPage(childID: child.id, childName: child.name, title: paper))
        }
      }
    }
  }
}

/// One thing to do together, and one to ask about.
private struct AtHome: View {
  let home: SharedReport.AtHomePayload

  var body: some View {
    HStack(alignment: .top, spacing: 16) {
      ArtView(art: .kind(.home), side: 56)
      VStack(alignment: .leading, spacing: 8) {
        Text(verbatim: home._do).writtenIn(home.language)
        Text(verbatim: home.ask).fontWeight(.medium).writtenIn(home.language)
      }
      .typeStyle(.lessonText)
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(20)
    .background(
      Color.success.opacity(0.15), in: .rect(cornerRadius: Radius.xl, style: .continuous)
    )
    .accessibilityElement(children: .combine)
    .accessibilityLabel(
      Text(
        verbatim: [String(localized: "At home", table: "Family"), home._do, home.ask]
          .joined(separator: ", ")))
  }
}

/// The page a child wrote and what they can do now, in plain words, once their teacher showed it.
private struct ShownPage: View {
  let writing: ShownWriting
  let child: FamilyChild

  var body: some View {
    let words = SchoolSubject.name(writing.about.additionalProperties, in: child.languages)

    Section {
      VStack(alignment: .leading, spacing: 12) {
        if let photo = writing.photo?.value1 {
          StagePhoto(name: photo.name, workID: photo.workId)
        }

        HStack(alignment: .top, spacing: 16) {
          Text(verbatim: words)
            .typeStyle(.lead)
            .frame(maxWidth: .infinity, alignment: .leading)
          ReadAloudButton(language: Locale.appLanguage.identifier, lines: [words])
        }
      }
      .listBlock()
    } header: {
      SectionTitle(
        Text(
          "Writing", tableName: "Family",
          comment: "Over how one child has learned to write so far."))
    }
  }
}

// MARK: - The rest, each by its picture

/// What's behind the report's doors.
enum ReportPart: CaseIterable {
  case tests, notes, days, earlier

  fileprivate var title: LocalizedStringResource {
    switch self {
    case .days:
      LocalizedStringResource(
        "Days away", table: "School", comment: "Opens the days a student was away or late.")
    case .earlier:
      LocalizedStringResource(
        "Earlier", table: "Family",
        comment: "A family opens the grades of the terms before this one.")
    case .notes: LocalizedStringResource("Teachers’ notes", table: "Family")
    case .tests: LocalizedStringResource("Tests", table: "Family")
    }
  }

  fileprivate var picture: PictureKind {
    switch self {
    case .days: .plan
    case .earlier: .grades
    case .notes: .notes
    case .tests: .test
    }
  }

  fileprivate func isThere(in details: ChildDetails) -> Bool {
    switch self {
    case .days:
      details.days.days.contains { ![.ahead, .notTaken, .unrecognized].contains($0.state) }
    case .earlier: (details.report?.terms.count ?? 0) > 1
    case .notes: !details.notes.isEmpty
    case .tests: details.report?.tests.isEmpty == false
    }
  }
}

struct ReportPartPage: SchoolPage {
  let childID: String
  let part: ReportPart

  var failureScreen: FailureScreen { .children }
  var screen: some View { ReportPartSheet(page: self) }
}

private struct ReportPartSheet: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: ReportPartPage

  var body: some View {
    DetailsSheet(title: Text(page.part.title)) {
      if let details = dependencies.family.child(page.childID).value {
        switch page.part {
        case .days: DaysAtSchool(read: details.days, title: nil)
        case .earlier:
          if let report = details.report {
            ForEach(report.terms.dropFirst(), id: \.key) { TermMarks(report: report, term: $0) }
          }
        case .notes: notes(details)
        case .tests:
          Section {
            ForEach(details.report?.tests ?? [], id: \.assignmentId) { SharedTestRow(test: $0) }
          }
        }
      }
    } footer: {
      EmptyView()
    }
  }

  private func notes(_ details: ChildDetails) -> some View {
    Section {
      ForEach(details.notes, id: \.id) { note in
        let kind = noteKindName(key: note.kind.key, name: note.kind.name)

        ListRow(
          note.words ?? kind,
          descriptionFacts: [note.words == nil ? nil : kind, note.writtenBy].compactMap(\.self)
        ) {
          EmptyView()
        } trailing: {
          Text(verbatim: PlanDate.text(note.day, today: details.today))
        }
      }
    }
  }
}

/// The last few, and then how many more there are.
private struct NewestTests: View {
  private static let most = 3

  @State private var showsAll = false

  let tests: [SchoolSchemas.SharedTest]

  var body: some View {
    let isCut = !showsAll && tests.count > Self.most + 1

    Section {
      ForEach(isCut ? Array(tests.prefix(Self.most)) : tests, id: \.assignmentId) {
        SharedTestRow(test: $0)
      }
      if isCut {
        Button {
          showsAll = true
        } label: {
          Text(verbatim: MoreDoor.words(tests.count - Self.most))
        }
        .buttonStyle(.ghost.onEdge(.leading))
        .buttonTone(.quiet)
      }
    } header: {
      SectionTitle(Text("Tests", tableName: "Family"))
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
private struct TermHeading: View {
  let report: SharedReport
  let term: ZoonkSchoolsAPI.Components.Schemas.SharedTerm
  /// Earlier terms are behind one that said it.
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

/// An earlier term's marks, a subject to a row.
private struct TermMarks: View {
  let report: SharedReport
  let term: ZoonkSchoolsAPI.Components.Schemas.SharedTerm

  var body: some View {
    let marked = term.subjects.compactMap { subject in
      subject.value.flatMap { value in
        report.paper.scales.additionalProperties[subject.gradeKey]
          .flatMap { MarkScale($0).show(value, locale: .appLanguage) }
      }
      .map { (subject: subject, mark: $0) }
    }

    if !marked.isEmpty {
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
      } header: {
        TermHeading(report: report, term: term, saysPass: false)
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

    AccessibilityStack(alignment: .top, spacing: 16, stackedSpacing: 8) {
      ArtView(art: .subject(subject.key, languages: report.paper.languages), side: 56)

      VStack(alignment: .leading, spacing: 8) {
        AccessibilityStack(alignment: .firstTextBaseline, spacing: 16, stackedSpacing: 4) {
          Text(
            verbatim: SchoolSubject.name(
              subject.name.additionalProperties, in: report.paper.languages)
          )
          .typeStyle(.stepHeading)
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)
          .accessibilityAddTraits(.isHeader)

          if let mark = subject.value.flatMap({ scale?.show($0, locale: .appLanguage) }) {
            MarkText(words: mark, style: .section)
          }
        }

        if let said {
          Text(verbatim: said.words)
            .typeStyle(.lessonText)
            .fixedSize(horizontal: false, vertical: true)
            .writtenIn(said.language)
        }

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
}

private struct MarkText: View {
  let words: String
  var style = TypeStyle.rowTitle

  var body: some View {
    Text(verbatim: words)
      .typeStyle(style.monospacedDigit())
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
