import SwiftUI

extension View {
  /// Calls `leave` once what `person` did is sent, and asks them first when it can't be. `isAsked`
  /// is over as it asks or leaves.
  func sendsFirst(
    of person: PersonHere, isAsked: Binding<Bool>, thenLeaves leave: @escaping () -> Void
  ) -> some View {
    modifier(SendsFirst(person: person, isAsked: isAsked, leave: leave))
  }

  /// Says, once each, what the school turned down of what waited here.
  func saysWhatWasRefused() -> some View { modifier(SaysWhatWasRefused()) }
}

private struct SendsFirst: ViewModifier {
  /// On a line that carries nothing, whoever has the device next would find the app still open.
  private static let mostWait = Duration.seconds(3)

  @Environment(SchoolDependencies.self) private var dependencies

  let person: PersonHere
  @Binding var isAsked: Bool
  let leave: () -> Void

  /// The classes whose work is only on this device, while somebody is being asked.
  @State private var unsent: [String] = []

  func body(content: Content) -> some View {
    content
      .task(id: isAsked) {
        guard isAsked else { return }
        if !labels.isEmpty { await send() }
        guard !Task.isCancelled else { return }
        unsent = labels
        isAsked = false
        if unsent.isEmpty { leave() }
      }
      .alert(
        Text("Not everything is sent yet", tableName: "Places"),
        isPresented: Binding {
          !unsent.isEmpty
        } set: {
          if !$0 { unsent = [] }
        }
      ) {
        Button(action: leave) {
          Text("Log out", tableName: "Places")
        }
        Button(role: .cancel) {
        } label: {
          Text("Stay", tableName: "Places")
        }
      } message: {
        Text(
          "What you did with \(unsent.formatted(.list(type: .and).locale(.appLanguage))) is only on this device. Log in here again within two days and it’s sent.",
          tableName: "Places", comment: "The variable is one class or more, such as 3A and 4B.")
      }
  }

  private func send() async {
    let waiting = dependencies.waiting
    let isOver = AsyncStream<Void> { over in
      Task {
        await waiting.sendAll()
        over.finish()
      }
      Task {
        try? await Task.sleep(for: Self.mostWait)
        over.finish()
      }
    }

    for await _ in isOver {}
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
