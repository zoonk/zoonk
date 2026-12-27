import SwiftUI
import ZoonkSchoolsAPI

typealias TownSchool = ZoonkSchoolsAPI.Components.Schemas.TownSchool
typealias TownTest = ZoonkSchoolsAPI.Components.Schemas.TownTest
typealias StudentsHere = ZoonkSchoolsAPI.Components.Schemas.StudentsHere
private typealias KeyToCheck = ZoonkSchoolsAPI.Components.Schemas.KeyToCheck

/// A town office's day, as the web's: the tests its schools take and the keys to look at, then every
/// school by name, with who came today and what it needs its office for.
struct TownDay: View {
  let read: Resource<TownToday>

  var body: some View {
    if let day = read.value {
      if !day.tests.isEmpty || !day.keysToCheck.isEmpty {
        Section {
          ForEach(day.tests, id: \.roundId) { TownTestRow(test: $0) }
          ForEach(day.keysToCheck, id: \.roundTestId) { key in
            WebPageRow(
              words: Text(
                "Answer key to check", tableName: "Today",
                comment:
                  "To whoever made a test: a teacher says the answer key of one of its questions is wrong."
              ), symbol: "key", detail: key.about, detailStyle: .meta,
              page: WebAddress.school("results/rounds/\(key.roundId)/\(key.roundTestId)"))
          }
        }
      }

      if !day.schools.isEmpty { TownSchools(schools: day.schools) }
    } else if read.lastReadFailed {
      Section { PartNotRead(read: read).listBlock() }
    }
  }
}

/// A test a town's schools are taking, with its days and how many classes are done. The web's to open.
struct TownTestRow: View {
  let test: TownTest

  var body: some View {
    Link(destination: WebAddress.school("results/rounds/\(test.roundId)")) {
      ListRow(test.title, description: Text(verbatim: test.days)) {
        RowSymbol("list.clipboard")
      } trailing: {
        HStack(spacing: 8) {
          Text(
            "\(test.done) of \(test.of) classes", tableName: "Today",
            comment: "How many classes finished a test, of all that have it."
          )
          .typeStyle(.meta)
          Image(systemName: "arrow.up.right.square")
        }
      }
    }
    .foregroundStyle(.primary)
  }
}

private struct TownSchools: View {
  /// As many as somebody goes through at once. With more, they look for one by its name.
  private static let easyToSee = 12

  private enum Only: Hashable { case needs }

  @Environment(SchoolDependencies.self) private var dependencies
  @State private var typed = ""
  @State private var only: Only?

  let schools: [TownSchool]

  var body: some View {
    let now = dependencies.clock.now
    let needs = schools.filter { $0.need(at: now) != nil }
    let words = typed.trimmingCharacters(in: .whitespaces)
    let shown = (only == .needs ? needs : schools).filter {
      words.isEmpty || $0.name.localizedStandardContains(words)
    }

    Section {
      everyoneHere.listBlock()

      if schools.count > Self.easyToSee {
        SchoolSearch(typed: $typed)
        if !needs.isEmpty {
          FilterChips(
            groups: [Only.needs], selection: $only, name: Text("Schools", tableName: "Today")
          ) { group in
            if group == nil {
              Text(
                "All", tableName: "Today",
                comment: "Every school of a town, beside only those that need its office.")
              Text(schools.count, format: .number)
            } else {
              Text(
                "To look at", tableName: "Today",
                comment: "Only the schools that need something from their town's office.")
              Text(needs.count, format: .number)
            }
          }
          .listBlock()
        }
      }

      ForEach(shown, id: \.id) { school in
        RowLink(value: AnySchoolPage(TownSchoolPage(schoolID: school.id, name: school.name))) {
          TownSchoolRow(school: school, need: school.need(at: now))
        }
      }

      if shown.isEmpty {
        Text("No school by that name", tableName: "Today")
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .listBlock()
      }
    }
  }

  /// Everyone who's at school today, in the schools that said so far.
  @ViewBuilder private var everyoneHere: some View {
    let said = schools.compactMap(\.here?.value1)

    if said.isEmpty {
      SectionTitle(Text("Schools", tableName: "Today"))
    } else {
      HereToday(
        came: .init(here: said.reduce(0) { $0 + $1.here }, of: said.reduce(0) { $0 + $1.of }),
        counted: Text(
          "here, in the \(said.count) schools counted so far", tableName: "Today",
          comment:
            "Under how many of a town's students are at school. Not every school has said yet."))
    }
  }
}

private struct SchoolSearch: View {
  @Binding var typed: String
  @FocusState private var isFocused: Bool

  private let prompt = Text("School name", tableName: "Today")

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      TextField(text: $typed, prompt: prompt) { prompt }
        .autocorrectionDisabled()
        .submitLabel(.search)
        .focused($isFocused)
    }
    .typeStyle(.body)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .listRowSeparator(.hidden)
    .listBlock()
  }
}

/// How many came, big, over what was counted so far.
struct HereToday: View {
  let came: StudentsHere
  let counted: Text

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      BigQuantity(came.words, style: .heroTitle)
      counted.typeStyle(.body).foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }
}

private struct TownSchoolRow: View {
  let school: TownSchool
  let need: SchoolNeed?

  var body: some View {
    ListRow(
      school.name,
      description: school.start == .ready ? Text(verbatim: students(school.students)) : nil,
      footnote: need.map { needLine($0.words) }
    ) {
      SchoolCrest(
        name: school.name, color: school.color, url: school.crestUrl.flatMap(URL.init), size: 32)
    } trailing: {
      if let came = school.here?.value1 { DayDetail(words: came.words) }
    }
  }
}

/// How many students, and never a number for a handful of them.
func students(_ count: Int?) -> String {
  count.map { String(localized: "\($0) students", table: "Teacher") }
    ?? String(localized: "Fewer than 5 students", table: "Today")
}

/// Something only the town's office can move, with the mark every such thing has.
func needLine(_ words: String) -> Text {
  Text(
    "\(Text(Image(systemName: "exclamationmark.circle")).foregroundStyle(Color(.warning))) \(Text(verbatim: words).foregroundStyle(Color(.foreground)))"
  )
}

/// The one thing a school needs its town's office for now, the one that holds back the others first.
enum SchoolNeed: Hashable {
  case nobodyIn, noStudents, attendance
  case test(String)

  var words: String {
    switch self {
    case .nobodyIn:
      String(
        localized: "Nobody signed in yet", table: "Today",
        comment: "[school-need] Nobody who works at this school ever signed in.")
    case .noStudents:
      String(
        localized: "No students yet", table: "Today",
        comment: "[school-need] A school that brought no list of its students yet.")
    case .attendance: String(localized: "Attendance not taken", table: "Today")
    case .test(let title):
      String(
        localized: "Hasn’t given “\(title)”", table: "Today",
        comment:
          "[school-need] None of a school's classes began a test its town gave them. The title is the town's own."
      )
    }
  }
}

extension TownSchool {
  func need(at now: Date) -> SchoolNeed? {
    switch start {
    case .nobodyIn: .nobodyIn
    case .noStudents: .noStudents
    case .ready, .unrecognized:
      if let lateAt, lateAt <= now { .attendance } else { testToGive.map(SchoolNeed.test) }
    }
  }
}

extension StudentsHere {
  /// "61 of 64".
  var words: String {
    String(
      localized: "\(here) of \(of)", table: "Today",
      comment: "How many students are at school today, of the whole class.")
  }
}

extension TownTest {
  fileprivate var days: String {
    SchoolDay.test(
      SchoolDay.near(lastDay, today: today), on: lastDay, opensOn: firstDay, today: today)
  }
}

extension KeyToCheck {
  /// "Mathematics, Grade 6".
  fileprivate var about: String {
    [subjectName.additionalProperties, gradeName.additionalProperties]
      .map { SchoolSubject.name($0, in: languages) }
      .joined(separator: ", ")
  }
}
