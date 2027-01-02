import SwiftUI

/// Whose app this is and the way to another school, then who is signed in and the way out, which the
/// next person holding this device needs in sight.
struct PersonBar: ToolbarContent {
  let person: PersonHere
  /// The most a school's name takes, which the bar would otherwise drop.
  let nameWidth: CGFloat
  /// The page was scrolled, so its own title is in the bar and the school's name leaves it the room.
  let hasTitle: Bool
  /// The week is the web's own page, and only someone with classes has one to look at.
  let hasWeek: Bool
  /// An iPad's tabs leave the bar no room for it, so it's under their face.
  let isWeekInMenu: Bool
  /// Where a name, a class or a place is found from here.
  let findsAt: SchoolHere?

  var body: some ToolbarContent {
    if !hasTitle {
      ToolbarItem(placement: .topBarLeading) { SchoolMenu(nameWidth: nameWidth) }
        .sharedBackgroundVisibility(.hidden)
    }
    if hasWeek, !isWeekInMenu {
      ToolbarItem(placement: .topBarTrailing) {
        Link(destination: WebAddress.school("week")) {
          Label {
            Text(
              "Week", tableName: "Today", comment: "[timetable] A teacher's classes of one week.")
          } icon: {
            Image(systemName: "calendar")
          }
        }
      }
    }
    if let findsAt {
      ToolbarItem(placement: .topBarTrailing) { FindButton(schoolID: findsAt.id) }
    }
    if (hasWeek && !isWeekInMenu) || findsAt != nil {
      ToolbarSpacer(.fixed, placement: .topBarTrailing)
    }
    // A circle already, which the bar's glass would widen.
    ToolbarItem(placement: .topBarTrailing) {
      AccountMenu(person: person, edge: .trailing, hasWeek: hasWeek && isWeekInMenu)
    }
    .sharedBackgroundVisibility(.hidden)
  }
}

private struct FindButton: View {
  @Environment(SchoolRouter.self) private var router

  let schoolID: String

  var body: some View {
    Button {
      router.show(sheet: FindPage(schoolID: schoolID))
    } label: {
      Label {
        FindPage.title
      } icon: {
        Image(systemName: "magnifyingglass")
      }
    }
  }
}

private struct SchoolMenu: View {
  private struct Choice: Identifiable {
    let person: PersonHere
    let school: SchoolHere
    var id: String { "\(person.id) \(school.id)" }
  }

  @Environment(SchoolSessions.self) private var sessions

  let nameWidth: CGFloat

  private var choices: [Choice] {
    sessions.here.people.flatMap { person in
      person.who.schools.map { Choice(person: person, school: $0) }
    }
  }

  var body: some View {
    if let current = sessions.here.school {
      if choices.count > 1 {
        Menu {
          ForEach(choices) { choice in
            Toggle(isOn: isOpen(choice)) {
              Text(verbatim: choice.school.name)
              if let jobs = choice.school.jobs { Text(verbatim: jobs) }
            }
          }
        } label: {
          name(of: current, isMenu: true)
        }
        .menuSwitches()
        // The bar's own style would move the name in from the page's edge.
        .menuStyle(.button)
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: current.name))
        .accessibilityHint(
          Text(
            "Open another school", tableName: "Places",
            comment: "VoiceOver: what pressing the school's name does."))
      } else {
        name(of: current, isMenu: false)
      }
    }
  }

  private func isOpen(_ choice: Choice) -> Binding<Bool> {
    Binding {
      choice.person.id == sessions.here.currentID && choice.school.id == sessions.here.school?.id
    } set: { _ in
      sessions.open(school: choice.school.id, as: choice.person)
    }
  }

  private func name(of school: SchoolHere, isMenu: Bool) -> some View {
    HStack(spacing: 10) {
      SchoolCrest(school)
      WidthCap(cap: nameWidth) {
        Text(verbatim: school.name)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(.leading)
          .lineLimit(2)
      }
      if isMenu {
        Image(systemName: "chevron.down")
          .imageScale(.small)
          .foregroundStyle(.mutedForeground)
      }
    }
  }
}

/// A name's own width, up to `cap`: a bar offers its items no width to go by.
private struct WidthCap: Layout {
  let cap: CGFloat

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    guard let name = subviews.first else { return .zero }
    let width = min(name.sizeThatFits(.unspecified).width, cap)
    return name.sizeThatFits(ProposedViewSize(width: width, height: nil))
  }

  func placeSubviews(
    in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()
  ) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(bounds.size))
  }
}

/// Under somebody's face: who they are and the way out. A student's is the buddy they picked.
struct AccountMenu: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  let person: PersonHere
  /// The end of the bar it's at. The face stands on that edge, like the page under it.
  let edge: HorizontalEdge
  var hasWeek = false

  @State private var asksToLeave = false

  var body: some View {
    let name = person.who.name ?? ""

    Menu {
      Section(who) {
        if person.who.kind == .student { StudentMenuItems() }
        if hasWeek {
          webItem(
            Text(
              "Week", tableName: "Today", comment: "[timetable] A teacher's classes of one week."),
            page: "week")
        }
        if let school = dependencies.sessions.here.school {
          if school.runsSchool, school.hasLibrary {
            webItem(Text(SchoolPlace.library.title), page: "library")
          }
          if school.hasSettings {
            webItem(Text("Settings", tableName: "Places"), page: "settings")
          }
        }
        if let email = person.who.email {
          Button {
            router.show(
              sheet: HelpPage(person: person, email: email, dependencies: dependencies))
          } label: {
            Label {
              Text("Help", tableName: "Places", comment: "[support] Writes to Zoonk's team.")
            } icon: {
              Image(systemName: "lifepreserver")
            }
          }
        }
        Button {
          asksToLeave = true
        } label: {
          Label {
            Text("Log out", tableName: "Places")
          } icon: {
            Image(systemName: "rectangle.portrait.and.arrow.right")
          }
        }
      }
    } label: {
      Group {
        if let buddy = person.who.buddy {
          BuddyCharacter(look: buddy.look, crop: .face).frame(width: 32, height: 32)
        } else {
          Face(initials: Face.initials(of: name))
        }
      }
      .frame(minWidth: 44, minHeight: 44, alignment: edge == .leading ? .leading : .trailing)
      .contentShape(.rect)
    }
    // The bar's own style would move the face in from the page's edge.
    .menuStyle(.button)
    .buttonStyle(.plain)
    .accessibilityLabel(
      Text("Your account, \(name)", tableName: "Places", comment: "The menu with who is signed in")
    )
    .sendsFirst(of: person, isAsked: $asksToLeave) { dependencies.sessions.signOut(person) }
  }

  private func webItem(_ words: Text, page: String) -> some View {
    Link(destination: WebAddress.school(page)) {
      Label {
        words
      } icon: {
        OutsideMark()
      }
    }
  }

  /// Which account this is, when the name alone doesn't say.
  private var who: String {
    let email = person.who.email == person.who.name ? nil : person.who.email
    return [person.who.name, email].compactMap(\.self).joined(separator: "\n")
  }
}

extension SchoolHere {
  /// What somebody is there: their jobs, and a parent or guardian.
  fileprivate var jobs: String? {
    var words = roles.compactMap { $0.name ?? Self.word(for: $0.role) }
    if isFamily { words.append(String(localized: "Parent or guardian", table: "Places")) }
    var seen: Set<String> = []
    let known = words.filter { seen.insert($0).inserted }
    return known.isEmpty ? nil : known.formatted(.list(type: .and).locale(.appLanguage))
  }

  /// Nil for a job this build has no word for, which then goes unsaid.
  private static func word(for role: String) -> String? {
    switch role {
    case "coordinator": String(localized: "Coordinator", table: "Places")
    case "counselor": String(localized: "Counselor", table: "Places")
    case "finance": String(localized: "Finance", table: "Places")
    case "office": String(localized: "Office", table: "Places")
    case "principal": String(localized: "Principal", table: "Places")
    case "substitute": String(localized: "Substitute", table: "Places")
    case "teacher", "teacherAlone": String(localized: "Teacher", table: "Places")
    case "townOffice": String(localized: "Education office", table: "Places")
    default: nil
    }
  }
}
