import SwiftUI
import ZoonkSchoolsAPI

private typealias Leader = SeenTownSchool.LeadersPayloadPayload
private typealias TownClass = SeenTownSchool.ClassesPayloadPayload

/// One school of a town, for the town's office, with `name` drawn at once.
struct TownSchoolPage: SchoolPage {
  let schoolID: String
  let name: String

  var failureScreen: FailureScreen { .today }
  var screen: some View { TownSchoolScreen(page: self) }
}

private struct TownSchoolScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let page: TownSchoolPage

  var body: some View {
    let read = dependencies.today.townSchools[page.schoolID]

    Group {
      switch read.state {
      case .loaded(let school): TownSchoolParts(school: school)
      case .failed, .empty: PageNotRead(read)
      case .idle, .loading: PageLoading()
      }
    }
    .barTitleAfterHero(page.name)
    .loads(read)
  }
}

/// Who runs it, its classes and who's here, the town's tests there and what the web draws of its results.
private struct TownSchoolParts: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.openURL) private var openURL

  let school: SeenTownSchool

  private var isLate: Bool { school.lateAt.map { $0 <= dependencies.clock.now } ?? false }

  var body: some View {
    ZoonkList {
      Section { head }

      Section {
        if school.classes.isEmpty {
          Text(verbatim: SchoolNeed.noStudents.words)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .listBlock()
        } else {
          FlowLayout(spacing: 20) { ForEach(classes, id: \.id, content: circle) }.listBlock()
        }
      } header: {
        SectionTitle(
          Text("Classes", tableName: "Today", comment: "The groups of students a school teaches.")
        ) {
          if let here = school.here?.value1 {
            Text(
              verbatim: hereWords(
                here.here, of: here.of,
                isSoFar: isSoFar(here, of: school.students, lateAt: school.lateAt)))
          } else if isLate {
            Text(
              "No attendance yet", tableName: "Today",
              comment: "Classes whose attendance nobody took yet.")
          }
        }
      }

      if !school.tests.isEmpty {
        Section {
          Doors {
            ForEach(school.tests, id: \.roundId) { test in
              Door(test.title, kind: .test, line: test.classesDone, isOnWeb: true) {
                openURL(WebAddress.school("results/rounds/\(test.roundId)"))
              }
            }
          }
          .listBlock()
        }
      }

      if school.hasResults || (school.trainingMinutes ?? 0) > 0 {
        Section {
          if school.hasResults {
            WebPageRow(
              words: Text(
                "Results", tableName: "Today", comment: "How the whole school is doing."),
              symbol: "chart.bar", page: WebAddress.school("schools/\(school.id)"))
          }
          if let minutes = school.trainingMinutes, minutes > 0 {
            ListRow(
              Text("Teacher training", tableName: "Today"),
              description: Text(
                "Last 12 months", tableName: "Today",
                comment: "The courses a school's teachers took, and for how long.")
            ) {
              RowSymbol("graduationcap")
            } trailing: {
              DayDetail(words: PlanDate.exactDuration(seconds: minutes * 60))
            }
          }
        }
      }
    }
  }

  @ViewBuilder private var head: some View {
    let leaders = school.leaders ?? []

    TitleBlock {
      ThingHead(
        school.name, art: .crest(name: school.name, color: school.color, url: school.crestUrl),
        line: leaders.first.map(\.line)
          ?? (school.leaders == nil
            ? nil
            : String(
              localized: "No principal yet", table: "Today",
              comment: "A school whose town never invited who runs it.")))
    } about: {
      ForEach(leaders, id: \.id) { leader in
        VStack(alignment: .leading, spacing: 8) {
          if leader.id != leaders.first?.id {
            Text(verbatim: leader.line).typeStyle(.body).foregroundStyle(.mutedForeground)
          }
          Reach(leader: leader)
        }
        .padding(.top, 10)
      }
    }
  }

  /// From the first grade on.
  private var classes: [TownClass] {
    let order = school.grades.map(\.key)
    let place = { (one: TownClass) in order.firstIndex { $0 == one.gradeKeys.first } ?? 0 }
    return school.classes.enumerated()
      .sorted { (place($0.element), $0.offset) < (place($1.element), $1.offset) }
      .map(\.element)
  }

  /// How many of it are here, or how many it has while nobody said.
  private func circle(_ one: TownClass) -> some View {
    let here = one.here?.value1

    return VStack(spacing: 6) {
      ClassCircle(name: one.name, state: here == nil && isLate ? .untaken : .plain, size: 72)
      Text(verbatim: here?.words ?? one.students?.formatted() ?? " ")
        .typeStyle(.meta.monospacedDigit())
        .foregroundStyle(.mutedForeground)
    }
    .accessibilityElement(children: .combine)
  }
}

/// The call and the email that reach whoever runs a school.
private struct Reach: View {
  @Environment(\.openURL) private var openURL

  let leader: Leader

  var body: some View {
    FlowLayout(spacing: 8) {
      if let phone = leader.phone {
        button("tel:\(phone.filter { !$0.isWhitespace })", symbol: "phone") {
          Text(
            "Call \(leader.name)", tableName: "Today",
            comment: "[phone] Opens the phone's own dialer on a principal's number.")
        }
        .buttonStyle(.mainAction)
      }
      if let email = leader.email {
        let words = Text(
          "Email", tableName: "Today", comment: "An empty box for an email address.")

        if leader.phone == nil {
          button("mailto:\(email)", symbol: "envelope") { words }.buttonStyle(.mainAction)
        } else {
          button("mailto:\(email)", symbol: "envelope") { words }.buttonStyle(.outline)
        }
      }
    }
  }

  private func button(_ address: String, symbol: String, @ViewBuilder label: () -> Text)
    -> some View
  {
    Button {
      if let url = URL(string: address) { openURL(url) }
    } label: {
      Label(title: label) { Image(systemName: symbol) }
    }
    .accessibilityLabel(
      symbol == "envelope" ? Text("Email \(leader.name)", tableName: "Today") : label())
  }
}

extension Leader {
  /// "Dana Whitlock · (555) 555-0123".
  fileprivate var line: String {
    [
      name, phoneShown,
      isIn
        ? nil
        : String(
          localized: "Hasn’t signed in yet", table: "Today",
          comment: "Of a school's principal who was invited and never came in."),
    ].compactMap(\.self).filter { !$0.isEmpty }.joinedFacts()
  }
}
