import SwiftUI
import ZoonkSchoolsAPI

/// A student's own marks, by the name their place gives them.
struct MyMarksPage: SchoolPage {
  let name: String

  var failureScreen: FailureScreen { .marks }
  var screen: some View { MyMarksScreen(name: name) }
}

/// Once their teacher shared them: the newest test, then each term by subject.
private struct MyMarksScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let name: String

  var body: some View {
    OwnPage(name, dependencies.student.marks) { marks in
      if let shared = marks.shared {
        Year(marks: shared)
        SharedTests(tests: Array(shared.tests.prefix(1)), isNewest: true)
        ForEach(shared.terms, id: \.key) { TermSection(marks: shared, term: $0) }
        SharedTests(tests: Array(shared.tests.dropFirst()), isNewest: false)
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

private struct TermSection: View {
  @Environment(SchoolRouter.self) private var router

  let marks: SharedMarks
  let term: SchoolSchemas.SharedTerm

  var body: some View {
    let termName = marks.name(term.name.additionalProperties)

    if !term.subjects.isEmpty {
      Section {
        ForEach(term.subjects, id: \.id) { subject in
          let name = marks.name(subject.name.additionalProperties)
          let scale = marks.scale(of: subject)

          OpenRow {
            router.show(
              sheet: SubjectMarksSheet(
                termKey: term.key, subjectID: subject.id, title: name, termName: termName))
          } label: {
            ListRow(name, valuePart: .declared) {
              SubjectGlyph(subject: SchoolSubject.color(of: subject.key))
            } trailing: {
              if let scale, scale.isMarked, !subject.hasOwnLevels {
                ResultText(scale: scale, value: subject.value)
              }
            }
          }
        }
      } header: {
        SectionTitle(Text(verbatim: termName))
      }
    }
  }
}

/// The newest one is what a student came to see.
private struct SharedTests: View {
  @Environment(SchoolRouter.self) private var router

  let tests: [SharedTest]
  let isNewest: Bool

  var body: some View {
    if isNewest, let test = tests.first {
      Section {
        AccessibilityStack(alignment: .bottom, spacing: 16) {
          VStack(alignment: .leading, spacing: 4) {
            BigQuantity(pointsText(test.points, of: test.outOf))
            Text(verbatim: test.title)
              .typeStyle(.rowTitle)
          }
          .frame(maxWidth: .infinity, alignment: .leading)

          Button {
            open(test)
          } label: {
            Text(
              "See why", tableName: "Study",
              comment: "Opens a test a student took, with why each answer is right.")
          }
          .buttonStyle(.outline)
          .controlSize(.large)
        }
        .padding(20)
        .panel()
        .listBlock()
      }
    } else if !tests.isEmpty {
      Section {
        ForEach(tests, id: \.assignmentId) { test in
          OpenRow {
            open(test)
          } label: {
            ListRow(test.title) {
              SubjectGlyph(subject: SchoolSubject.color(of: test.subjectKey))
            } trailing: {
              Text(verbatim: pointsText(test.points, of: test.outOf))
            }
          }
        }
      } header: {
        SectionTitle(Text("Tests", tableName: "Study"))
      }
    }
  }

  private func open(_ test: SharedTest) {
    router.open(TestResultPage(assignmentID: test.assignmentId, title: test.title))
  }
}

/// A result, with the letter that stands for its number where the place has them.
struct ResultText: View {
  let scale: MarkScale?
  let value: Double?

  var body: some View {
    let mark = value.flatMap { scale?.parts(of: $0, locale: .appLanguage) }

    HStack(alignment: .firstTextBaseline, spacing: 10) {
      if let number = mark?.number, let label = mark?.label {
        Text(verbatim: number)
          .foregroundStyle(.mutedForeground)
        Text(verbatim: label)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
      } else {
        Text(verbatim: mark?.number ?? mark?.label ?? "–")
          .typeStyle(.rowTitle)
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
