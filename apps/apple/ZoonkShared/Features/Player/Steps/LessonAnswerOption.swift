import SwiftUI

struct LessonAnswerOption: Equatable {
  enum Kind: Equatable {
    case stopTalking(listenInstead: Bool)
    case talk
    case stopListening
    case listen
    /// Leave the practice for another day.
    case notNow
  }

  let owner: UUID
  let kind: Kind
  let choose: @MainActor () -> Void

  static func == (lhs: Self, rhs: Self) -> Bool {
    lhs.owner == rhs.owner && lhs.kind == rhs.kind
  }

  @MainActor
  var button: some View {
    Button(action: choose) {
      switch kind {
      case .stopTalking:
        Label {
          Text("I can’t talk now", tableName: "Player")
        } icon: {
          Image(systemName: "mic.slash")
        }
      case .talk:
        Label {
          Text("I can talk now", tableName: "Player")
        } icon: {
          Image(systemName: "mic")
        }
      case .stopListening:
        Label {
          Text("I can’t listen now", tableName: "Player")
        } icon: {
          Image(systemName: "speaker.slash")
        }
      case .listen:
        Label {
          Text("I can listen now", tableName: "Player")
        } icon: {
          Image(systemName: "ear")
        }
      case .notNow:
        Label {
          Text("Not now", tableName: "Player")
        } icon: {
          Image(systemName: "clock")
        }
      }
    }
    .accessibilityHint(
      kind == .stopTalking(listenInstead: true)
        ? Text(
          LocalizedStringResource(
            "listenInstead", defaultValue: "Listen", table: "Player",
            comment: "[play-sound] A button that plays a sound"))
        : Text(verbatim: ""))
  }
}

/// The screen's own choices in its menu. A line heard instead of said has two: to say it, and to
/// stop hearing it.
struct LessonAnswerOptionKey: PreferenceKey {
  static let defaultValue: [LessonAnswerOption] = []

  static func reduce(value: inout [LessonAnswerOption], nextValue: () -> [LessonAnswerOption]) {
    value += nextValue().filter { next in !value.contains { $0.kind == next.kind } }
  }
}

struct LessonAnswerOptionItems: View {
  let options: [LessonAnswerOption]

  var body: some View {
    ForEach(options, id: \.owner) { $0.button }
  }
}

extension View {
  func lessonAnswerOption(
    _ kind: LessonAnswerOption.Kind?, choose: @escaping @MainActor () -> Void
  ) -> some View {
    modifier(LessonAnswerOptionModifier(kind: kind, choose: choose))
  }
}

private struct LessonAnswerOptionModifier: ViewModifier {
  @Environment(\.isEnabled) private var isEnabled
  // A replacement canvas can offer the same action with a new binding, including after a fold.
  @State private var owner = UUID()

  let kind: LessonAnswerOption.Kind?
  let choose: @MainActor () -> Void

  func body(content: Content) -> some View {
    content.transformPreference(LessonAnswerOptionKey.self) { options in
      if isEnabled, let kind {
        options.insert(LessonAnswerOption(owner: owner, kind: kind, choose: choose), at: 0)
      }
    }
  }
}
