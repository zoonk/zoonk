import SwiftUI

struct ExplainFirstButton: View {
  let state: LessonPlayerState
  let store: LessonPlayerStore

  var body: some View {
    if state.canExplainFirst {
      Button {
        store.explainFirst()
      } label: {
        Label {
          Text(
            "Explain first", tableName: "Player",
            comment:
              "Button the learner taps to see the lesson's explanation before answering this question."
          )
        } icon: {
          Image(systemName: "book")
        }
      }
      .buttonStyle(.borderless)
      .typeStyle(.body)
    }
  }
}

/// The learner's own example when it's ready as the screen shows, otherwise the everyday one every
/// learner reads, which then stays: a sentence never changes under someone reading it.
struct LessonExampleLine: View {
  let everyday: String?
  let own: String?
  @State private var showsOwn: Bool

  init(everyday: String?, own: String?) {
    self.everyday = everyday
    self.own = own
    _showsOwn = State(initialValue: own != nil || everyday == nil)
  }

  var body: some View {
    if let line = showsOwn ? own : everyday {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Image(systemName: showsOwn ? "person" : "lightbulb")
          .foregroundStyle(.mutedForeground)
          .frame(minWidth: 16)
        LessonRichText(line)
      }
      .typeStyle(.lessonContext)
      .foregroundStyle(Color(.foreground))
      .padding(.leading, 18)
      .overlay(alignment: .leading) {
        Rectangle().fill(.border).frame(width: 2)
      }
      .accessibilityElement(children: .combine)
      .accessibilityLabel(
        showsOwn
          ? Text(
            "Your example: \(LessonRichText.spoken(line))", tableName: "Player",
            comment: "VoiceOver label of the learner's personal example")
          : Text(
            "Everyday example: \(LessonRichText.spoken(line))", tableName: "Player",
            comment: "VoiceOver label of a lesson's example from daily life"))
    }
  }
}

/// Help with a teaching screen on the learner's page of a spread, as main's aside offers it beside
/// one on wide screens: two of the buddy's suggestions for the screen, or anything else.
struct LessonScreenHelp: View {
  @Environment(LearnerSummaryStore.self) private var learnerSummary

  let store: LessonPlayerStore

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      Label {
        Text(
          "Ask \(learnerSummary.buddyDisplayName) about this screen", tableName: "Player")
      } icon: {
        Image(systemName: "bubble.left.and.text.bubble.right")
      }
      .typeStyle(.note)
      .foregroundStyle(.mutedForeground)

      TapChips {
        ForEach((store.lesson?.tutorSuggestions ?? []).prefix(2), id: \.id) { suggestion in
          Button {
            store.ask(suggestionId: suggestion.id.rawValue)
          } label: {
            Text(suggestion.label)
          }
        }

        Button {
          store.ask()
        } label: {
          Text(
            "Ask something else", tableName: "Player",
            comment: "Opens the buddy to ask about the screen in the learner's own words")
        }
      }
      .environment(\.locale, formattingLocale(store.lesson?.language ?? "en"))
    }
    .accessibilityElement(children: .contain)
  }
}

extension View {
  /// Notices a long pause on a teaching screen, and tells VoiceOver once the buddy offers help.
  func offersBuddyHelp(on step: LessonStep, store: LessonPlayerStore) -> some View {
    modifier(BuddyHelpOffer(step: step, store: store))
  }
}

private struct BuddyHelpOffer: ViewModifier {
  @Environment(\.lessonTutor) private var tutor
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learnerSummary

  let step: LessonStep
  let store: LessonPlayerStore

  func body(content: Content) -> some View {
    let name = learnerSummary.buddyDisplayName

    content
      .announcesStatus(
        store.offersHelp && tutor.panel != nil
          ? String(
            localized: "\(name) can explain this another way.", table: "Tutor",
            comment:
              "VoiceOver hears this once the buddy offers help to a learner who looks stuck. The argument is the buddy's name."
          ) : nil
      )
      .task(id: Pause(stepId: step.id, isActive: scenePhase == .active, touches: store.touches)) {
        guard scenePhase == .active, let delay = step.strugglePause else { return }
        try? await Task.sleep(for: delay)
        if !Task.isCancelled { store.pausedOn = step.id }
      }
  }

  private struct Pause: Hashable {
    let stepId: String
    let isActive: Bool
    let touches: Int
  }
}

extension LessonStep {
  /// How long a learner can stay on an explanation or worked example without touching anything
  /// before help is offered: three times its reading time at 150 words a minute, at least 45 s.
  var strugglePause: Duration? {
    let text: String

    switch content {
    case .explanation(let content):
      text = "\(content.title ?? "") \(content.text)"
    case .workedExample(let content):
      text = ([content.problem] + content.steps.map(\.text) + [content.result]).joined(
        separator: " ")
    default:
      return nil
    }

    let words = WordCount.count(text)
    let readingSeconds = Double(words) / 150 * 60
    return .seconds(max(45, readingSeconds * 3))
  }
}
