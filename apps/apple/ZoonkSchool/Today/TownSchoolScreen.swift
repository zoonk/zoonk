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

/// Who runs it, its day and its classes, the town's tests there and what the web draws of its results.
private struct TownSchoolParts: View {
  @Environment(SchoolDependencies.self) private var dependencies

  let school: SeenTownSchool

  var body: some View {
    ZoonkList {
      Section { PageHeader(school.name).listBlock() }

      if let leaders = school.leaders {
        Section {
          if leaders.isEmpty {
            needLine(
              String(
                localized: "No principal yet", table: "Today",
                comment: "A school whose town never invited who runs it.")
            )
            .typeStyle(.meta)
            .listBlock()
          }
          ForEach(leaders, id: \.id) { LeaderRow(leader: $0) }
        }
      }

      Section {
        today.listBlock()
        ForEach(classes, id: \.id) { ClassRow(one: $0, school: school) }
      }

      if !school.tests.isEmpty {
        Section {
          ForEach(school.tests, id: \.roundId) { TownTestRow(test: $0) }
        } header: {
          SectionTitle(Text("Tests", tableName: "Today"))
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
              Text(
                "Teacher training, last 12 months", tableName: "Today",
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

  /// From the first grade on.
  private var classes: [TownClass] {
    let order = school.grades.map(\.key)
    let place = { (one: TownClass) in order.firstIndex { $0 == one.gradeKeys.first } ?? 0 }
    return school.classes.enumerated()
      .sorted { (place($0.element), $0.offset) < (place($1.element), $1.offset) }
      .map(\.element)
  }

  @ViewBuilder private var today: some View {
    if let came = school.here?.value1 {
      HereToday(
        came: came,
        counted: Text(
          "here, in the \(school.counted) classes counted so far", tableName: "Today",
          comment: "Under how many students are at school. Not every class has said yet."))
    } else if let lateAt = school.lateAt, lateAt <= dependencies.clock.now {
      needLine(SchoolNeed.attendance.words).typeStyle(.meta)
    }
    if school.classes.isEmpty {
      needLine(SchoolNeed.noStudents.words).typeStyle(.meta)
    }
  }
}

private struct LeaderRow: View {
  @Environment(\.openURL) private var openURL

  let leader: Leader

  var body: some View {
    ListRow(
      leader.name,
      description: Text("Principal", tableName: "Today", comment: "A job at a school."),
      footnote: leader.isIn ? nil : needLine(notIn)
    ) {
      PersonFace(person: FacePerson(id: leader.id, name: leader.name), size: 40)
    } trailing: {
      HStack(spacing: 8) {
        if let phone = leader.phone {
          reach("tel:\(phone.filter { !$0.isWhitespace })", symbol: "phone") {
            Text(
              "Call \(leader.name)", tableName: "Today",
              comment: "[phone] Opens the phone's own dialer on a principal's number.")
          }
        }
        if let email = leader.email {
          reach("mailto:\(email)", symbol: "envelope") {
            Text("Email \(leader.name)", tableName: "Today")
          }
        }
      }
    }
  }

  private var notIn: String {
    String(
      localized: "Hasn’t signed in yet", table: "Today",
      comment: "Of a school's principal who was invited and never came in.")
  }

  private func reach(_ address: String, symbol: String, @ViewBuilder label: () -> Text) -> some View
  {
    Button {
      if let url = URL(string: address) { openURL(url) }
    } label: {
      Label(title: label) { Image(systemName: symbol) }
        .labelStyle(.iconOnly)
    }
    .buttonStyle(.outline)
  }
}

private struct ClassRow: View {
  let one: TownClass
  let school: SeenTownSchool

  var body: some View {
    let grades = school.grades.filter { one.gradeKeys.contains($0.key) }
      .map { SchoolSubject.name($0.name.additionalProperties, in: school.languages) }
      .joined(separator: ", ")

    ListRow(
      one.name, descriptionFacts: [grades, one.students.map(students) ?? ""].filter { !$0.isEmpty }
    ) {
    } trailing: {
      if let came = one.here?.value1 { CameToday(came: came) }
    }
  }
}
