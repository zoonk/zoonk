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
  /// ring's share. The ring only eases toward its end, so once the usual time since the wait began
  /// has passed by the clock, no time is shown.
  static func minutesLeft(seconds: Double, share: Double, since: Date, at date: Date) -> Int? {
    let left = seconds * (1 - share)

    guard date < since.addingTimeInterval(seconds), left >= 15 else {
      return nil
    }

    return Int((left / 60).rounded(.up))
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
  /// When the wait began: once its usual time has passed by the clock, no time is shown. The ring
  /// only eases toward its end, so it alone would keep "about 1 min" up long after.
  let since: Date
  /// The progress at a moment, from 0 to 1.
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

  @ScaledMetric(relativeTo: .subheadline) private var size = 40.0
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var settled = false

  var body: some View {
    Image(systemName: "play")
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

/// Main's `TryLessonRow`: under the strip, in its panel, the way to the lessons to try.
struct TryLessonRow: View {
  let open: () -> Void

  @ScaledMetric(relativeTo: .subheadline) private var mark = 40.0

  var body: some View {
    VStack(spacing: 0) {
      // Main's `border-t`: a list row draws no `Divider`.
      Rectangle()
        .fill(Color.border)
        .frame(height: 1)
        .accessibilityHidden(true)

      Button(action: open) {
        HStack(spacing: 12) {
          Image(systemName: "play")
            .typeStyle(.rowTitle)
            .frame(width: mark)
            .accessibilityHidden(true)

          Text(TryLessonWords.title)
            .typeStyle(.body)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)

          DisclosureChevron()
        }
        .padding(.horizontal, 12)
        .frame(minHeight: 44)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
    }
  }
}

/// "Try a lesson" names one thing everywhere: a section's title, a row under a wait's strip and the
/// lessons' own screen.
enum TryLessonWords {
  static var title: LocalizedStringResource {
    LocalizedStringResource(
      "Try a lesson", table: "Onboarding",
      comment:
        "Over a short list of real lessons anyone can play now, to see how Zoonk works. One lesson each, never a whole course."
    )
  }
}
