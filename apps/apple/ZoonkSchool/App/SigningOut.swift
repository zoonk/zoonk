import SwiftUI

extension View {
  /// Signs `person` out once what they did is sent, and asks before deleting what can't be.
  func signsOut(_ person: PersonHere, isAsked: Binding<Bool>) -> some View {
    modifier(SigningOut(person: person, isAsked: isAsked))
  }

  /// Says, once each, what the school turned down of what waited here.
  func saysWhatWasRefused() -> some View { modifier(SaysWhatWasRefused()) }
}

private struct SigningOut: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies

  let person: PersonHere
  @Binding var isAsked: Bool

  /// The classes whose work is only on this device, while somebody is being asked.
  @State private var unsent: [String] = []

  func body(content: Content) -> some View {
    content
      .task(id: isAsked) {
        guard isAsked else { return }
        if !labels.isEmpty { await dependencies.waiting.sendAll() }
        guard !Task.isCancelled else { return }
        unsent = labels
        if unsent.isEmpty { dependencies.sessions.signOut(person) } else { isAsked = false }
      }
      .alert(
        Text("Not everything is sent yet", tableName: "Places"),
        isPresented: Binding {
          !unsent.isEmpty
        } set: {
          if !$0 { unsent = [] }
        }
      ) {
        Button(role: .destructive) {
          dependencies.sessions.signOut(person)
        } label: {
          Text("Log out", tableName: "Places")
        }
        Button(role: .cancel) {
        } label: {
          Text("Stay", tableName: "Places")
        }
      } message: {
        Text(
          "What you did with \(unsent.formatted(.list(type: .and).locale(.appLanguage))) is only on this phone. Logging out deletes it.",
          tableName: "Places", comment: "The variable is one class or more, such as 3A and 4B.")
      }
  }

  private var labels: [String] {
    var seen: Set<String> = []
    return dependencies.waiting.left(by: person).map(\.label).filter { seen.insert($0).inserted }
  }
}

private struct SaysWhatWasRefused: ViewModifier {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router

  func body(content: Content) -> some View {
    let refused = dependencies.waiting.refused.first
    let words = refused.flatMap { change in
      dependencies.waitingKinds.first { $0.name == change.kind }?.refusedWords(change.label)
    }

    content.alert(
      words.map { Text($0) } ?? Text(verbatim: ""),
      isPresented: Binding {
        words != nil && router.isTop(0)
      } set: { isShown in
        if !isShown, let refused { dependencies.waiting.acknowledge(refused) }
      }
    ) {
    }
  }
}
