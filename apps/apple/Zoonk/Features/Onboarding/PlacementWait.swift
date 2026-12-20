import SwiftUI

/// Placement's wait while its questions are written, for placement and the Focus test: the strip
/// over the lessons to try, with Skip and its note until the test is ready.
struct PlacementWaitScreen: View {
  /// The goal being set up; nil on a plan that's already there.
  let onboarding: GoalOnboarding?
  let goalID: String
  let run: GenerationWait
  let failure: GenerationFailure?
  let holding: WaitHolding?
  /// Another of the screen's saves is running.
  let isActing: Bool
  let skip: Skip
  let onRetry: (GenerationFailure) -> Void

  @State private var openedAt = Date.now

  /// The way out of the wait, under its lessons to try.
  struct Skip {
    let label: Text
    let note: BarNote?
    let isBusy: Bool
    let failed: Bool
    let action: () -> Void
  }

  static var laterNote: BarNote {
    BarNote(
      LocalizedStringResource("You can take the test later, from your plan.", table: "Onboarding"),
      tone: .status)
  }

  static func skipNote(_ hint: BarNote?, failed: Bool) -> BarNote? {
    guard failed else { return hint }
    guard let hint else { return BarNote(TestCopy.saveFailure) }
    return BarNote { FailedSkip(hint: hint) }
  }

  private struct FailedSkip: View {
    @Environment(\.multilineTextAlignment) private var alignment
    let hint: BarNote

    var body: some View {
      VStack(alignment: alignment == .trailing ? .trailing : .leading, spacing: 8) {
        BarNote(TestCopy.saveFailure)
        hint
      }
    }
  }

  static let questionsReady = LocalizedStringResource(
    "Your test is ready", table: "Onboarding",
    comment: "Title of placement's wait once its questions are ready")

  var body: some View {
    let failure = holding == nil ? failure : nil
    let shown = holding == nil ? run : run.finished
    let title =
      holding == nil
      ? Text(
        "Getting your test ready", tableName: "Onboarding")
      : Text(Self.questionsReady)

    WaitScreen(
      tried: onboarding == nil ? .entry : .wait(goalId: goalID),
      stepsTitle: title,
      ready: holding.map { holding in
        WaitReady(
          label: Text(
            "Start", tableName: "Onboarding",
            comment: "[start-button] Opens a test once its questions are ready"),
          action: holding.moveOn)
      },
      extraNote: holding == nil
        ? Self.skipNote(skip.note, failed: skip.failed && !skip.isBusy) : nil
    ) {
      WaitPanel {
        if let failure {
          StoppedStrip(failure: failure, isActing: isActing || skip.isBusy) { onRetry(failure) }
        } else if holding != nil {
          ReadyStrip(title: Text(Self.questionsReady), arrives: true)
        } else {
          WaitStrip(
            label: title, seconds: GenerationWait.usualSeconds(run.kind),
            since: shown.runStartedAt ?? openedAt
          ) {
            shown.shownShare(at: $0)
          }
        }
      }
    } progress: {
      if failure == nil { WaitHeading(title: title) }

      Section {
        GenerationTimeline(
          wait: shown, failure: failure, isActing: isActing || skip.isBusy,
          act: failure.map { failure in { onRetry(failure) } })
      }
      .listRowSeparator(.hidden)
    } extra: {
      if holding == nil {
        BusyButton(isBusy: skip.isBusy, action: skip.action) {
          skip.label
        }
        .quietAction()
        .buttonSizing(.flexible)
        .disabled(isActing)
      }
    }
    .measuresWait(
      surface: "placementWait", contentKind: "curriculum", goalID: goalID,
      onboardingID: onboarding?.onboardingID
    ).testTop(.open)
  }

  /// Reads until the questions come: each event of the goal's run says when to read again, then a
  /// few more reads, more slowly each time. `isWaiting` reads and says whether they still aren't
  /// there. False when it gave up, so the wait offers its retry.
  static func follow(
    generationID: String?, store: OnboardingStore, apply: (GenerationEvent) -> Void,
    isWaiting: () async -> Bool
  ) async -> Bool {
    guard await isWaiting() else {
      return true
    }

    if let generationID {
      do {
        for try await var event in store.events(generationID: generationID) {
          event.clockOffset = store.clockOffset(run: generationID, measured: event.clockOffset)
          apply(event)

          guard await isWaiting() else {
            return true
          }
        }
      } catch {
        // A dropped stream falls back to reading again below.
      }
    }

    // The questions come from a run of their own once the skills are saved.
    for delay in [3, 5, 8, 13, 21, 34] {
      try? await Task.sleep(for: .seconds(delay))

      guard !Task.isCancelled, await isWaiting() else {
        return true
      }
    }

    return Task.isCancelled
  }
}
