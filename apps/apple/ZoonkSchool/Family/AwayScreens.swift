import SwiftUI
import ZoonkSchoolsAPI

/// Which of a family's children, where there are several.
struct WhoIsAwayPage: SchoolPage {
  var failureScreen: FailureScreen { .children }
  var screen: some View { WhoIsAway() }
}

private struct WhoIsAway: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  var body: some View {
    let title = String(
      localized: "Who’s away or late?", table: "Family",
      comment: "Asks a parent which of their children won't come to school or comes later.")

    PickChild(title: title, children: children) { router.open(WhyAwayPage(childID: $0.id)) }
  }

  private var children: [FamilyChild] {
    (dependencies.today.family.value?.children ?? []).filter { $0.nextClassDay != nil }
  }
}

/// Why first, as pictures, then which days.
struct WhyAwayPage: SchoolPage {
  let childID: String

  var failureScreen: FailureScreen { .children }
  var screen: some View { WithChild(id: childID) { WhyAway(child: $0) } }
}

extension AwayReason {
  fileprivate var words: String {
    switch self {
    case .later:
      String(
        localized: "Coming later", table: "Family",
        comment: "A family said their child comes later.")
    case .other:
      String(
        localized: "Something else", table: "Family", comment: "Why a child won't be at school.")
    case .sick:
      String(localized: "Sick", table: "Family", comment: "Why a child won't be at school.")
    }
  }

  fileprivate var picture: PictureKind {
    switch self {
    case .later: .late
    case .other: .talk
    case .sick: .sick
    }
  }
}

private struct WhyAway: View {
  @Environment(SchoolRouter.self) private var router

  let child: FamilyChild

  var body: some View {
    let title = String(
      localized: "Why is \(child.name) away or late?", table: "Family",
      comment: "Asks a parent why their child won't come to school or comes later.")

    ZoonkList {
      Section {
        ThingHead(title, art: .faces([child.face]))
        Doors {
          ForEach([AwayReason.sick, .later, .other], id: \.self) { reason in
            Door(reason.words, kind: reason.picture) {
              router.open(AwayDaysPage(childID: child.id, reason: reason))
            }
          }
        }
        .followsBlock()
        .listRowSeparator(.hidden)
        .listBlock()
      }
    }
    .barTitleAfterHero(title)
  }
}

/// Which days, picked from the next ones with classes, or from a calendar when it's another.
struct AwayDaysPage: SchoolPage {
  let childID: String
  let reason: AwayReason

  var failureScreen: FailureScreen { .children }
  var screen: some View {
    WithChild(id: childID) { AwayDaysScreen(child: $0, reason: reason) }
  }
}

private struct AwayDaysScreen: View {
  private static let mostWords = 1000

  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.stacksContent) private var isStacked

  let child: FamilyChild
  let reason: AwayReason

  @State private var days: AwayDays
  /// The first day is picked for them, so the first one they press takes its place.
  @State private var isSuggested = true
  @State private var isOther: Bool
  @State private var words = ""
  @State private var change = OneChange()

  /// Somebody comes later to one day.
  private var isLater: Bool { reason == .later }

  init(child: FamilyChild, reason: AwayReason) {
    self.child = child
    self.reason = reason
    let today = PlanDate.date(child.today.day) ?? .now
    let first = child.classDays.first ?? child.nextClassDay
    _days = State(
      initialValue: AwayDays(today: today, firstDay: first.flatMap { PlanDate.date($0) } ?? today))
    _isOther = State(initialValue: child.classDays.isEmpty)
  }

  var body: some View {
    let title =
      isLater
      ? String(
        localized: "Which day?", table: "Family",
        comment: "Asks a parent on which day their child comes to school later.")
      : String(
        localized: "Which days?", table: "Family",
        comment: "Asks a parent on which days their child won't be at school.")

    ZoonkList {
      Section {
        ThingHead(title, art: .kind(reason.picture))

        Group {
          if isOther { calendar } else { nextDays }
          LineField(
            text: $words, title: Text("Say more", tableName: "Family"), limit: Self.mostWords)
        }
        .frame(maxWidth: 576, alignment: .leading)
        .followsBlock()
        .listRowSeparator(.hidden)
        .listBlock()
      }
    }
    .barTitleAfterHero(title)
    .scrollDismissesKeyboard(.interactively)
    .bottomBar(note: problem.map { BarNote($0) }) {
      BusyButton(isBusy: change.running != nil, action: tell) {
        Text("Tell the school", tableName: "Family")
      }
      .buttonStyle(.mainAction)
    }
    .onVisitEnd { change.leave() }
  }

  private var nextDays: some View {
    let row =
      isStacked ? AnyLayout(VStackLayout(spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))

    return VStack(alignment: .leading, spacing: 8) {
      row {
        ForEach(child.classDays, id: \.self) { day in
          if let date = PlanDate.date(day) {
            DayTile(
              day: day, isPicked: days.starts <= date && date <= (isLater ? days.starts : days.ends)
            ) { press(date) }
          }
        }
      }

      Button {
        isOther = true
      } label: {
        if isLater {
          Text(
            "Another day", tableName: "Family",
            comment: "Picks a day that isn't among the next five.")
        } else {
          Text(
            "Other days", tableName: "Family",
            comment: "Picks days that aren't among the next five.")
        }
      }
      .buttonStyle(.ghost.onEdge(.leading))
    }
  }

  /// A day after the ones picked goes on to it, one before starts there, and one of them is alone
  /// again.
  private func press(_ day: Date) {
    if isLater || isSuggested || (day >= days.starts && day <= days.ends) {
      isSuggested = false
      days.start(on: day)
      days.end(on: day)
    } else if day > days.ends {
      days.end(on: day)
    } else {
      days.start(on: day)
    }
  }

  private var calendar: some View {
    VStack(alignment: .leading, spacing: 8) {
      DatePicker(
        selection: Binding {
          days.starts
        } set: {
          days.start(on: $0)
        }, in: days.startsWithin,
        displayedComponents: .date
      ) {
        isLater
          ? Text("Day", tableName: "Family", comment: "The day a child comes in late to school.")
          : Text("Starts", tableName: "Family", comment: "The day a child's absence starts.")
      }

      if !isLater {
        Divider()

        DatePicker(
          selection: Binding {
            days.ends
          } set: {
            days.end(on: $0)
          }, in: days.endsWithin,
          displayedComponents: .date
        ) {
          Text("Ends", tableName: "Family", comment: "The day a child's absence ends.")
        }
      }
    }
    .typeStyle(.rowTitle)
    // A calendar day, the same wherever this phone is.
    .environment(\.timeZone, .gmt)
  }

  private var problem: LocalizedStringResource? {
    change.problem.map {
      switch $0.reason {
      case "alreadyAsked":
        LocalizedStringResource(
          "The school asked you about this day. Answer their message.", table: "Family")
      case "alreadyKnown":
        LocalizedStringResource("The school already knows about that day.", table: "Family")
      case "isHere":
        LocalizedStringResource("A class marked them here today.", table: "Family")
      case "noClasses":
        LocalizedStringResource("There’s no school on those days.", table: "Family")
      default: .notSaved
      }
    }
  }

  private func tell() {
    let (reason, starts, ends) = (
      reason, PlanDate.isoDate(days.starts), PlanDate.isoDate(isLater ? days.starts : days.ends)
    )
    let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
    let (family, id) = (dependencies.family, child.id)
    // Only then is the child's own page right on Today.
    let isOnToday =
      dependencies.today.family.value?.children.count == 1
      && sessions.current?.who.hasOnlyFamily == true

    change.run("away", [reason.rawValue, starts, ends, words]) { key in
      await family.sayAway(id, reason: reason, starts: starts, ends: ends, words: words, key: key)
    } then: { next in
      family.told.said = (id, next)
      // Back to where the child is, which says what the school knows and takes it back.
      router.open(.today)
      if !isOnToday { router.open(ChildPage(childID: id)) }
    }
  }
}

private struct DayTile: View {
  let day: String
  let isPicked: Bool
  let press: () -> Void

  var body: some View {
    Button(action: press) {
      VStack(spacing: 2) {
        let leaf = PlanDate.leaf(day)
        Text(verbatim: leaf.weekday).typeStyle(.meta)
        Text(verbatim: leaf.day)
          .typeStyle(.pageTitle.monospacedDigit())
      }
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .foregroundStyle(Color(isPicked ? .background : .foreground))
      .frame(maxWidth: .infinity)
      .padding(.vertical, 12)
      .background(
        isPicked ? Color(.foreground) : Color.muted.opacity(0.7),
        in: .rect(cornerRadius: Radius.xl, style: .continuous))
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: PlanDate.text(day, today: day, weekday: true)))
    .accessibilityAddTraits(isPicked ? [.isButton, .isSelected] : .isButton)
  }
}
