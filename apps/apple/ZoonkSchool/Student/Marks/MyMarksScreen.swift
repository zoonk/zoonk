import SwiftUI
import ZoonkSchoolsAPI

/// A student's own marks, by the name their place gives them.
struct MyMarksPage: SchoolPage {
  let name: String

  var failureScreen: FailureScreen { .marks }
  var screen: some View { MyMarksScreen(name: name) }
}

/// Once their teacher shared them: one term at a time, the newest first, each subject's what it's made
/// of a press away, and then their tests.
struct MyMarksScreen: View {
  private static let year = "year"

  private struct Shown: Identifiable {
    let id: String
    let name: String
  }

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var picked: String?

  let name: String

  var body: some View {
    OwnPage(name, dependencies.student.marks) { marks in
      if let shared = marks.shared {
        let views = views(shared)
        let current = views.first { $0.id == picked } ?? views.first

        if let current {
          Section {
            VStack(alignment: .leading, spacing: 20) {
              if views.count > 1 { field(views, current) }
              if let term = shared.terms.first(where: { $0.key == current.id }) {
                TermGrades(marks: shared, term: term)
              }
            }
            .listBlock()
          }
          if current.id == Self.year { Year(marks: shared) }
        }
        SharedTests(tests: shared.tests)
      } else {
        Section {
          Text(
            "They show up here when your teacher shares them.", tableName: "Study",
            comment: "A student's page of marks before their teacher shared any."
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
        }
      }
    }
  }

  private func views(_ marks: SharedMarks) -> [Shown] {
    let student = marks.paper.students.first
    let hasYear =
      marks.isYearForTeacher || student?.outcome != nil
      || student?.subjects.contains { $0.year != nil } == true
    return (hasYear ? [Shown(id: Self.year, name: marks.paper.words.year)] : [])
      + marks.terms.map { Shown(id: $0.key, name: marks.name($0.name.additionalProperties)) }
  }

  private func field(_ views: [Shown], _ current: Shown) -> some View {
    Menu {
      Picker(selection: Binding(get: { current.id }, set: { picked = $0 })) {
        ForEach(views) { Text(verbatim: $0.name).tag($0.id) }
      } label: {
        Text(
          "Term", tableName: "Study",
          comment: "Names the field where a student picks which term's grades to see.")
      }
      .pickerStyle(.inline)
    } label: {
      HStack(spacing: 6) {
        Text(verbatim: current.name)
        Image(systemName: "chevron.up.chevron.down").typeStyle(.meta)
      }
    }
    .menuStyle(.button)
    .buttonStyle(.outline)
  }
}

func pointsText(_ points: Double, of all: Double) -> String {
  String(
    localized: "\(schoolNumber(points)) of \(schoolNumber(all))", table: "Study",
    comment: "What a test came to: points of all there were, such as 8 of 10.")
}

func schoolNumber(_ number: Double) -> String {
  number.formatted(
    .number.precision(.fractionLength(0...2)).rounded(rule: ActivityNumberFormat.halfUp)
      .locale(.appLanguage))
}

private struct TermGrades: View {
  @Environment(\.stacksContent) private var isStacked
  @Environment(SchoolRouter.self) private var router

  let marks: SharedMarks
  let term: SchoolSchemas.SharedTerm

  var body: some View {
    LazyVGrid(
      columns: [GridItem(.adaptive(minimum: isStacked ? 300 : 150), spacing: 12)], spacing: 12
    ) {
      ForEach(term.subjects, id: \.id) { subject in
        let name = marks.name(subject.name.additionalProperties)
        let scale = marks.scale(of: subject)
        let isMarked = scale?.isMarked == true && !subject.hasOwnLevels

        Button {
          router.show(
            sheet: SubjectMarksSheet(
              termKey: term.key, subjectID: subject.id, title: name,
              termName: marks.name(term.name.additionalProperties)))
        } label: {
          VStack(spacing: 6) {
            ArtView(art: .subject(subject.key, languages: marks.paper.languages), side: 48)
            if isMarked {
              ResultText(scale: scale, value: subject.value, style: .pageTitle)
                .minimumScaleFactor(0.6)
            }
            Text(verbatim: name).typeStyle(.note.weight(.medium))
          }
          .multilineTextAlignment(.center)
          .padding(.horizontal, 12)
          .padding(.vertical, 24)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
          .background(
            Color.muted.opacity(0.7), in: .rect(cornerRadius: Radius.xl, style: .continuous))
        }
        .buttonStyle(.press)
        .accessibilityElement(children: .combine)
      }
    }
  }
}

private struct SharedTests: View {
  @Environment(SchoolRouter.self) private var router

  let tests: [SharedTest]

  var body: some View {
    if !tests.isEmpty {
      Section {
        ForEach(tests, id: \.assignmentId) { test in
          OpenRow {
            router.open(TestResultPage(assignmentID: test.assignmentId, title: test.title))
          } label: {
            HStack(spacing: 12) {
              ArtView(art: .kind(.test), side: 40)
              Text(withSigns: test.title)
                .typeStyle(.rowTitle)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading)
              Text(verbatim: pointsText(test.points, of: test.outOf))
                .typeStyle(.rowTitle.monospacedDigit())
            }
          }
        }
      } header: {
        SectionTitle(Text("Tests", tableName: "Study"))
      }
    }
  }
}

/// A row that opens a page, ending in the app's one chevron.
struct OpenRow<Label: View>: View {
  let open: () -> Void
  @ViewBuilder let label: Label

  var body: some View {
    Button(action: open) {
      label
        .disclosureChevron()
        .paddedAsDividedRow()
    }
    .tint(.primary)
    .padsItselfAsDividedRow()
  }
}

/// A result, with the letter that stands for its number where the place has them.
struct ResultText: View {
  let scale: MarkScale?
  let value: Double?
  var style = TypeStyle.rowTitle

  var body: some View {
    let mark = value.flatMap { scale?.parts(of: $0, locale: .appLanguage) }

    HStack(alignment: .firstTextBaseline, spacing: 10) {
      if let number = mark?.number, let label = mark?.label {
        Text(verbatim: number)
          .foregroundStyle(.mutedForeground)
        Text(verbatim: label)
          .typeStyle(style)
          .foregroundStyle(Color(.foreground))
      } else {
        Text(verbatim: mark?.number ?? mark?.label ?? "–")
          .typeStyle(style)
          .foregroundStyle(Color(.foreground))
      }
    }
    .monospacedDigit()
  }
}

/// How their year ended, once the school shared it: the word for it, and what each subject added up
/// to.
private struct Year: View {
  let marks: SharedMarks

  var body: some View {
    let words = marks.paper.words
    let student = marks.paper.students.first
    let scale = MarkScale(marks.scale?.value1)

    if marks.isYearForTeacher {
      // In place of a young student's year, when it's news their teacher gives them.
      section(words.year) {
        ended(
          Text(
            "Your teacher will talk to you", tableName: "Study",
            comment:
              "On a young student's page, in place of how their year ended, when they repeat the grade or have more to do."
          ))
      }
    } else {
      let end = student?.outcome.flatMap(words.name)
      let marked = scale?.isMarked == true ? years(of: student) : []

      if end != nil || !marked.isEmpty {
        section(words.year) {
          if let end { ended(Text(verbatim: end)) }
          ForEach(marked, id: \.subject.id) { one in
            ListRow(marks.name(one.subject.name.additionalProperties), valuePart: .declared) {
              SubjectGlyph(subject: SchoolSubject.color(of: one.subject.key))
            } trailing: {
              ResultText(scale: scale, value: one.year)
            }
          }
        }
      }
    }
  }

  private func years(of student: SchoolSchemas.PaperFacts.StudentsPayloadPayload?)
    -> [(subject: SchoolSchemas.PaperFacts.SubjectsPayloadPayload, year: Double)]
  {
    marks.paper.subjects.compactMap { subject in
      student?.subjects.first { $0.id == subject.id }?.year.map { (subject, $0) }
    }
  }

  private func ended(_ words: Text) -> some View {
    words.typeStyle(.rowTitle).listBlock()
  }

  private func section<Content: View>(_ title: String, @ViewBuilder content: () -> Content)
    -> some View
  {
    Section {
      content()
    } header: {
      SectionTitle(Text(verbatim: title))
    }
  }
}

/// Everything a result is made of: each mark, how much it counts when they don't all count the same,
/// and what they add up to.
struct SubjectMarksSheet: SchoolPage {
  let termKey: String
  let subjectID: String
  let title: String
  let termName: String

  var failureScreen: FailureScreen { .marks }
  var screen: some View { SubjectMarks(sheet: self) }
}

private struct SubjectMarks: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let sheet: SubjectMarksSheet

  var body: some View {
    let marks = dependencies.student.marks.value?.shared
    let subject = marks?.terms.first { $0.key == sheet.termKey }?.subjects
      .first { $0.id == sheet.subjectID }

    DetailsSheet(title: Text(verbatim: sheet.title)) {
      Section {
        Text(verbatim: sheet.termName)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()

        if let comment = subject?.comment {
          Text(verbatim: comment)
            .typeStyle(.reading)
            .listBlock()
        }
      }

      if let marks, let subject { HowMade(marks: marks, subject: subject) }
    }
  }
}

private struct HowMade: View {
  let marks: SharedMarks
  let subject: SharedSubject

  var body: some View {
    let scale = marks.scale(of: subject)
    let counted = subject.parts.filter { $0.weight > 0 }
    let isEven = Set(counted.map(\.weight)).count <= 1

    if scale?.isMarked == true || !subject.parts.isEmpty {
      Section {
        ForEach(subject.parts, id: \.id) { part in
          ListRow(Text(verbatim: part.title), titleStyle: .body, valuePart: .declared) {
            EmptyView()
          } trailing: {
            HStack(spacing: 12) {
              if !isEven, part.weight > 0 {
                Text(
                  "×\(schoolNumber(part.weight))", tableName: "Study",
                  comment: "How many times one mark counts in the average, such as ×2.")
              }
              if let from = part.cell.from {
                Text(verbatim: pointsText(from.points, of: from.outOf))
              }
              mark(of: part)
                .foregroundStyle(Color(.foreground))
            }
          }
        }

        if !counted.isEmpty || subject.parts.isEmpty {
          ListRow(
            LocalizedStringResource(
              "Average", table: "Study", comment: "What a list of marks adds up to."),
            valuePart: .declared
          ) {
            EmptyView()
          } trailing: {
            ResultText(scale: scale, value: subject.value)
          }
        }
      }
    }
  }

  private func mark(of part: SharedPart) -> Text {
    if part.cell.state == .excused {
      return Text(
        "Doesn’t count", tableName: "Study", comment: "A mark this student doesn't owe.")
    }

    return Text(verbatim: shown(part) ?? "–")
  }

  private func shown(_ part: SharedPart) -> String? {
    guard let scale = marks.scale(of: subject, kind: part.kind), let given = part.cell.value else {
      return nil
    }

    if let number = given.value1 {
      let mark = scale.parts(of: number, locale: .appLanguage)
      return mark?.number ?? mark?.label
    }

    return given.value2.flatMap { scale.show(.level($0), locale: .appLanguage) }
  }
}
