import SwiftUI

/// Hosts that place it themselves (the player) return it from their hook; others use
/// `TutorAskButton`.
struct TutorPanel: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.locale) private var locale
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.stacksContent) private var isStacked
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(TutorStore.self) private var tutor

  let scope: TutorScope
  var quote: LessonTutorQuote?
  var isPane = false
  /// Main's offer when the learner seems stuck: the suggestion waits in the composer.
  var draft: TutorDraft?

  var body: some View {
    if isPane {
      thread
    } else {
      NavigationStack {
        sheetThread
          .navigationTitle(Text(verbatim: name))
          .navigationBarTitleDisplayMode(.inline)
          .sheetClose { dismiss() }
      }
      .zoonkSheet()
      .presentationDetents(isStacked ? [.large] : [Self.opening, .large])
      .presentationBackgroundInteraction(isStacked ? .disabled : .enabled(upThrough: Self.opening))
      .closesOnNavigation()
    }
  }

  @ViewBuilder private var sheetThread: some View {
    if scope.callTopic != nil, quote == nil {
      thread.navigationSubtitle(scope.panelDescription)
    } else {
      thread
    }
  }

  private var thread: some View {
    TutorThreadView(scope: scope, draft: draft) {
      if isPane {
        Text(verbatim: name)
          .typeStyle(.body.weight(.semibold))
          .accessibilityAddTraits(.isHeader)
      }

      if let quote {
        let line = quoteLine(quote)

        RichInlineText(line)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(Text(verbatim: line.said))
          .padding(.leading, 10)
          .overlay(alignment: .leading) {
            Rectangle()
              .fill(.border)
              .frame(width: 2)
          }
      }

      if conversation.turns.isEmpty, conversation.asking == nil, !loadFailed {
        let layout =
          isPane
          ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
          : AnyLayout(HStackLayout(alignment: .top, spacing: 10))

        layout {
          if isPane {
            BuddyFigure(look: summary.summary.value?.buddy ?? BuddyLook())
              .accessibilityHidden(true)
          } else {
            TutorAvatar()
          }

          Text("\(name) is an AI study buddy and can make mistakes.", tableName: "Tutor")
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
    }
  }

  private var loadFailed: Bool {
    if case .failed = conversation.thread.state { true } else { false }
  }

  private static let opening = PresentationDetent.fraction(0.7)

  private var conversation: TutorConversation {
    tutor.conversation(scope)
  }

  private var name: String {
    summary.buddyDisplayName
  }

  private func quoteLine(_ quote: LessonTutorQuote) -> RichInline {
    func response(_ value: RichInline) -> RichInline {
      var result = value
      result.text.foregroundColor = Color(.foreground)
      result.text.font = TypeStyle.note.weight(.medium).runFont(
        dynamicTypeSize, legibility: legibilityWeight)
      return result
    }

    let question = LessonRichText.typeset(quote.subject)
    let format: LocalizedStringResource
    let values: [RichInline]
    switch quote.answer {
    case .checked:
      format = LocalizedStringResource(
        "About your answer to “\(placeholder: .object)”", table: "Tutor", locale: locale)
      values = [question]
    case .picked(let text):
      format = LocalizedStringResource(
        "You picked \(placeholder: .object) on “\(placeholder: .object)”", table: "Tutor",
        locale: locale,
        comment: "The learner’s displayed choice followed by the lesson question or prompt.")
      values = [response(LessonRichText.typeset(text)), question]
    case .written(let text):
      format = LocalizedStringResource(
        "You wrote \(placeholder: .object) on “\(placeholder: .object)”", table: "Tutor",
        locale: locale,
        comment:
          "The learner’s displayed typed or spoken answer followed by the lesson question or prompt."
      )
      values = [response(RichInline(text: AttributedString(text))), question]
    case nil:
      format = LocalizedStringResource(
        "About “\(placeholder: .object)”", table: "Tutor", locale: locale,
        comment:
          "Heads the study buddy's panel with what the learner is asking about: a question, a lesson's title or the title of a lesson screen."
      )
      values = [question]
    }
    return RichInline(localized: format, inserting: values)
  }
}

extension View {
  /// Main's `BottomBarActions` with `ask`: the buddy is the bar's last item, after the main action,
  /// on every bar.
  func bottomBar<Actions: View>(
    note: BarNote? = nil, band: BarBand? = nil, ask: TutorScope?,
    @ViewBuilder _ actions: () -> Actions
  ) -> some View {
    bottomBar(note: note, band: band) {
      actions()

      if let ask {
        TutorAskButton(scope: ask)
          .tutorAskIcon()
      }
    }
  }
}

/// Styled where it sits: `tutorAskIcon()` in a task's bar.
struct TutorAskButton: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var summary
  @Environment(\.opensTutor) private var opensTutor

  let scope: TutorScope
  var quote: String?

  var body: some View {
    // The router presents the panel over the screen: the button can sit in a pane or a bar that a
    // resize draws again, and the panel stays.
    TutorAskControl(spoken: Text(scope.askLabel(summary.buddyDisplayName))) {
      let sheet = AppSheet.tutor(scope, quote: quote)

      if let opensTutor {
        opensTutor(sheet)
      } else {
        router.present(sheet)
      }
    }
  }
}

struct TutorAskControl: View {
  @Environment(LearnerSummaryStore.self) private var summary

  var spoken: Text?
  var offers = false
  let action: () -> Void

  var body: some View {
    let name = summary.buddyDisplayName
    let ask = Text("Ask \(name)", tableName: "Tutor")
    let title =
      offers
      ? Text(
        "Ask \(name). \(name) can explain this another way.",
        tableName: "Tutor",
        comment:
          "Accessible name of the button that opens the learner's buddy, once they look stuck on a lesson screen. The argument is the buddy's name."
      ) : ask

    Button(action: action) {
      Label {
        title
      } icon: {
        let buddy = summary.summary.value?.buddy ?? BuddyLook()
        BuddyFace(
          kind: buddy.kind, glasses: buddy.glasses,
          cue: offers ? ActCue(id: 1, act: .glance) : nil)
      }
    }
    .accessibilityLabel(spoken ?? title)
    .accessibilityInputLabels([ask, spoken ?? title])
  }
}

extension View {
  /// The ask-the-buddy button after a task's main action: main's 44pt outline square with the
  /// buddy's face, as tall as the action beside it, at every size. A face alone reads as a picture of
  /// somebody, so a question's bubble on its corner says what a press does; it fills when `offers`.
  func tutorAskIcon(offers: Bool = false) -> some View {
    labelStyle(.iconOnly)
      .buttonStyle(.outline.icon)
      .controlSize(.large)
      .overlay(alignment: .topTrailing) {
        TutorAskMark(isFilled: offers)
          .offset(x: 8, y: -8)
          .allowsHitTesting(false)
          .accessibilityHidden(true)
      }
      .barAsk()
  }
}

private struct TutorAskMark: View {
  let isFilled: Bool

  var body: some View {
    Image(systemName: "questionmark.bubble.fill")
      .symbolRenderingMode(.palette)
      .foregroundStyle(
        isFilled ? Color(.background) : Color(.mutedForeground),
        isFilled ? Color(.foreground) : Color(.background)
      )
      .overlay {
        if !isFilled {
          Image(systemName: "questionmark.bubble").foregroundStyle(.mutedForeground)
        }
      }
      .font(.system(size: 17, weight: .medium))
  }
}

/// Where the buddy's button opens its panel when the router can't yet, from inside another sheet.
/// One per sheet, so any two are equal and a new closure on each update doesn't redraw the button.
struct OpenTutorAction: Equatable {
  let open: @MainActor (AppSheet) -> Void

  @MainActor func callAsFunction(_ sheet: AppSheet) {
    open(sheet)
  }

  static func == (lhs: Self, rhs: Self) -> Bool { true }
}

extension EnvironmentValues {
  @Entry var opensTutor: OpenTutorAction?
}

struct TutorAvatar: View {
  @Environment(LearnerSummaryStore.self) private var summary

  var body: some View {
    BuddyCharacter(look: summary.summary.value?.buddy ?? BuddyLook(), crop: .face)
      .frame(width: 32, height: 32)
      .accessibilityHidden(true)
  }
}
