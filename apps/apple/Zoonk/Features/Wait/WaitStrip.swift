import SwiftUI

/// Main's `WaitPanel`: the strip and what rides with it (a "Try a lesson" row) in one panel.
struct WaitPanel<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    VStack(spacing: 0) {
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .clipShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    .panel()
  }
}

/// Main's `getMinutesLeft`: what's left of a wait that usually takes `seconds`; nil once the
/// estimate is nearly spent, where another minute would be a promise.
enum WaitEstimate {
  /// Main's `useMinutesLeft`: what's left of a wait that usually takes `seconds`, read from its
  /// ring's share and never under a minute. The ring only eases toward its end, so it's the clock
  /// that says the usual time since the wait began has passed: nil from then on.
  static func minutesLeft(seconds: Double, share: Double, since: Date, at date: Date) -> Int? {
    guard date < since.addingTimeInterval(seconds) else {
      return nil
    }

    return max(1, Int((seconds * (1 - share) / 60).rounded(.up)))
  }

  /// Main's `useAnimatedProgress`: toward almost done over the wait's usual time.
  static func share(since start: Date, seconds: Double, at date: Date) -> Double {
    let elapsed = max(0, date.timeIntervalSince(start))
    return 0.95 * (1 - exp(-elapsed / (seconds / 2)))
  }
}

/// Main's `WaitStrip`: a ring that fills, the real phase and about how long is left. A press shows
/// the work's steps.
struct WaitStrip: View {
  let label: Text
  let seconds: Double
  let since: Date
  let share: (Date) -> Double

  @Environment(\.showWaitSteps) private var showSteps
  @Environment(\.dynamicTypeSize) private var typeSize
  @ScaledMetric(relativeTo: .subheadline) private var mark = 40.0

  var body: some View {
    if let showSteps {
      Button(action: showSteps.show) { face }
        .buttonStyle(.plain)
    } else {
      face
    }
  }

  private var face: some View {
    TimelineView(.periodic(from: .now, by: 1)) { context in
      let shown = share(context.date)
      let minutes = WaitEstimate.minutesLeft(
        seconds: seconds, share: shown, since: since, at: context.date)

      HStack(spacing: 12) {
        // As on main, something still being written never draws a full ring, which means done.
        GoalRing(share: min(shown, 0.9), size: mark, turns: minutes == nil) {
          Image(systemName: "book")
            .foregroundStyle(.successText)
        }
        .accessibilityHidden(true)

        // At accessibility sizes the time goes under the words, so neither breaks mid-word.
        let words =
          typeSize.isAccessibilitySize
          ? AnyLayout(VStackLayout(alignment: .leading, spacing: 2))
          : AnyLayout(HStackLayout(spacing: 12))

        words {
          label
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
            .fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)

          if let minutes {
            Text(
              "about \(studyDuration(minutes: minutes))", tableName: "Onboarding",
              comment: "How long is left of a short wait, such as about 2 min."
            )
            .typeStyle(.data)
            .foregroundStyle(.mutedForeground)
            .fixedSize()
          }
        }
      }
      .padding(12)
      .contentShape(.rect)
      .accessibilityElement(children: .combine)
    }
  }
}

/// Main's `ReadyMark`: never a check, which means done. What's ready is something to play.
struct ReadyMark: View {
  /// It became ready while the learner was here: the mark settles in, once.
  var arrives = false
  let symbol: String

  @ScaledMetric private var size: CGFloat
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var settled = false

  init(arrives: Bool = false, symbol: String = "play", size: CGFloat = 40) {
    self.arrives = arrives
    self.symbol = symbol
    _size = ScaledMetric(wrappedValue: size, relativeTo: .subheadline)
  }

  var body: some View {
    Image(systemName: symbol)
      .typeStyle(.rowTitle)
      .foregroundStyle(.successText)
      .frame(width: size, height: size)
      .background(Color(.systemBackground), in: .circle)
      .overlay(Circle().strokeBorder(Color.success, lineWidth: 2))
      .scaleEffect(arrives && !settled && !reduceMotion ? 0.8 : 1)
      .opacity(arrives && !settled && !reduceMotion ? 0 : 1)
      .onAppear {
        guard arrives, !reduceMotion else { return }
        withAnimation(.spring(duration: 0.35, bounce: 0.2)) { settled = true }
      }
      .accessibilityHidden(true)
  }
}

/// Main's `LessonOneFacts`: "Lesson 1 · 4 min" under the learner's own first lesson.
struct LessonOneFacts: View {
  let minutes: Int

  var body: some View {
    Text(
      "Lesson 1 · \(studyDuration(minutes: minutes))", tableName: "Onboarding",
      comment: "Under the title of the first lesson of the learner's plan."
    )
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
  }
}

/// Main's `ReadyStrip`: what got ready, with the play mark on a tint. With `open`, the strip is a
/// way in itself; without it, the bar has the only way in.
struct ReadyStrip: View {
  let title: Text
  var facts: Int?
  var arrives = false
  var open: (() -> Void)?

  var body: some View {
    if let open {
      Button(action: open) { face }
        .buttonStyle(.plain)
        .accessibilityAddTraits(.isButton)
    } else {
      face
    }
  }

  private var face: some View {
    HStack(spacing: 12) {
      ReadyMark(arrives: arrives)

      VStack(alignment: .leading, spacing: 1) {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))

        if let facts {
          LessonOneFacts(minutes: facts)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(12)
    .background(Color.success.opacity(0.1))
    .contentShape(.rect)
    .accessibilityElement(children: .combine)
  }
}

/// Main's `HeldStrip`: the learner's own lesson while a limit holds it, `line` saying so. The way on
/// is in the bar.
struct HeldStrip: View {
  let title: Text
  let line: String

  @ScaledMetric(relativeTo: .subheadline) private var size = 40.0

  var body: some View {
    HStack(spacing: 12) {
      Image(systemName: "book")
        .typeStyle(.rowTitle)
        .foregroundStyle(.mutedForeground)
        .frame(width: size, height: size)
        .background(Color.muted, in: .circle)
        .accessibilityHidden(true)

      VStack(alignment: .leading, spacing: 2) {
        title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))

        Text(verbatim: line)
          .typeStyle(.note)
          .foregroundStyle(.mutedForeground)
      }
      .fixedSize(horizontal: false, vertical: true)
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .padding(12)
    .accessibilityElement(children: .combine)
  }
}

/// Main's `StoppedStrip`: the wait stopped, with its way to start again. The lessons to try stay.
struct StoppedStrip: View {
  let failure: GenerationFailure
  var isActing = false
  let retry: (() -> Void)?

  @Environment(\.dynamicTypeSize) private var typeSize
  @ScaledMetric(relativeTo: .subheadline) private var size = 40.0

  var body: some View {
    // At accessibility sizes the way out goes under the words, whole.
    let words =
      typeSize.isAccessibilitySize
      ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8))
      : AnyLayout(HStackLayout(spacing: 12))

    HStack(alignment: typeSize.isAccessibilitySize ? .top : .center, spacing: 12) {
      Image(systemName: failure == .connection ? "wifi.slash" : "exclamationmark.circle")
        .typeStyle(.rowTitle)
        .foregroundStyle(.warningText)
        .frame(width: size, height: size)
        .background(Color.warning.opacity(0.12), in: .circle)
        .overlay(Circle().strokeBorder(Color.warning, lineWidth: 2))
        .accessibilityHidden(true)

      words {
        Text(title)
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .fixedSize(horizontal: false, vertical: true)
          .frame(maxWidth: .infinity, alignment: .leading)

        if let retry {
          Button(action: retry) {
            Text(action)
          }
          .buttonStyle(.outline)
          .controlSize(.small)
          .disabled(isActing)
        }
      }
    }
    .padding(12)
    .announcesAlert(String(localized: title))
    .reportsShownFailure(shown)
  }

  private var shown: ShownFailure? {
    switch failure {
    case .generation: .preparationFailed
    case .notStarted: .preparationNotStarted
    case .connection: nil
    }
  }

  private var title: LocalizedStringResource {
    failure == .connection
      ? LocalizedStringResource(
        "Connection lost", table: "Onboarding", comment: "A wait that stopped getting updates")
      : LocalizedStringResource(
        "Something went wrong on our side", table: "Onboarding",
        comment:
          "The title of a notice over something being prepared for the learner (a lesson, a list, a map) that failed or never started. A Try again button follows."
      )
  }

  private var action: LocalizedStringResource {
    failure == .connection
      ? LocalizedStringResource(
        "Reconnect", table: "Onboarding", comment: "Follows a run again after lost updates")
      : LocalizedStringResource(
        "Try again", table: "Onboarding", comment: "Starts a failed run again")
  }
}
