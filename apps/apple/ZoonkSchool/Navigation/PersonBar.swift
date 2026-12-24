import SwiftUI

/// Whose app this is and the way to another school, then who is signed in and the way out, which the
/// next person holding this device needs in sight.
struct PersonBar: ToolbarContent {
  let person: PersonHere
  /// The most a school's name takes, which the bar would otherwise drop.
  let nameWidth: CGFloat

  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarLeading) { SchoolMenu(nameWidth: nameWidth) }
      .sharedBackgroundVisibility(.hidden)
    ToolbarItem(placement: .topBarTrailing) { AccountMenu(person: person) }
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
          Picker(selection: chosen) {
            ForEach(choices) { choice in
              VStack {
                Text(verbatim: choice.school.name)
                if let jobs = choice.school.jobs { Text(verbatim: jobs) }
              }
              .tag(choice.id)
            }
          } label: {
            Text("Open another school", tableName: "Places")
          }
          .pickerStyle(.inline)
          .labelsVisibility(.hidden)
        } label: {
          name(of: current, isMenu: true)
        }
        .accessibilityLabel(Text(verbatim: current.name))
        .accessibilityHint(Text("Open another school", tableName: "Places"))
      } else {
        name(of: current, isMenu: false)
      }
    }
  }

  private var chosen: Binding<String> {
    Binding {
      choices.first {
        $0.person.id == sessions.here.currentID && $0.school.id == sessions.here.school?.id
      }?.id ?? ""
    } set: { id in
      if let choice = choices.first(where: { $0.id == id }) {
        sessions.open(school: choice.school.id, as: choice.person)
      }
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

private struct AccountMenu: View {
  let person: PersonHere

  @State private var asksToLeave = false

  var body: some View {
    let name = person.who.name ?? ""

    Menu {
      Section(name) {
        if person.who.kind == .student { StudentMenuItems() }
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
      Face(initials: Face.initials(of: name))
    }
    .accessibilityLabel(
      Text("Your account, \(name)", tableName: "Places", comment: "The menu with who is signed in")
    )
    .signsOut(person, isAsked: $asksToLeave)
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
