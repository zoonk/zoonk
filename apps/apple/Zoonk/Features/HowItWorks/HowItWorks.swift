import SwiftUI

/// What the learner waits for while the story is told: lesson 1, or their plan.
struct PlanStoryWait {
  /// It can be opened, so its button takes the main place.
  let isReady: Bool
  /// It became ready while the learner was here.
  let arrives: Bool
  /// The one thing being written, or ready to open.
  let step: (Date) -> GuideStep
  /// A press made before what came up could be seen was for what was there.
  let ignoresPress: () -> Bool
}

/// Main's `HowItWorks`: how a plan works, one moment of studying a screen, as it usually goes and
/// then, on the learner's press, as it goes here. Nothing asks them anything or moves on by itself.
/// Told over a wait, what they wait for (`waitAction`) takes the main button once it's ready.
struct HowItWorks<WaitAction: View>: View {
  let story: PlanStory
  let facts: PlanStoryFacts
  let wait: PlanStoryWait?
  @ViewBuilder let waitAction: WaitAction

  @Environment(\.setupBarTouches) private var touches
  @Environment(\.stacksContent) private var wordsLead
  @Environment(\.windowWidth) private var windowWidth
  @Environment(\.windowHeight) private var windowHeight
  /// The card lands on the press that laid it, never as a resize draws it again.
  @State private var hasPressed = false

  var body: some View {
    let isOver = story.isTurned && story.isLast

    ZoonkList {
      Section {
        VStack(alignment: .leading, spacing: 20) {
          StoryTop(story: story, wait: wait)

          // At accessibility sizes the picture would fill the screen and push the words out of it.
          if wordsLead {
            lines
            picture
          } else {
            picture
            lines
          }
        }
      }
      .listRowSeparator(.hidden)
    }
    .bottomBar {
      if wait?.isReady == true {
        if !isOver {
          Button(action: press) { Text(onward) }
            .quietAction()
        }

        waitAction
      } else {
        if !isOver {
          Button {
            act(story.skip)
          } label: {
            Text("Skip", tableName: "HowItWorks", comment: "Leaves the story of how a plan works")
          }
          .quietAction()
        }

        Button(action: press) {
          Text(isOver ? Self.done : onward)
        }
        .buttonStyle(.mainAction)
        .keyboardShortcut(.defaultAction)
      }
    }
  }

  private var picture: some View {
    Button(action: press) {
      BeatPicture(beat: story.beat, facts: facts, isTurned: story.isTurned)
        .environment(\.drawingEm, em)
        .environment(\.celebrates, hasPressed)
    }
    .buttonStyle(StillButtonStyle())
    .allowsHitTesting(!story.isTurned)
    .accessibilityHidden(true)
    .id(story.beat)
  }

  private var lines: some View {
    BeatLines(beat: story.beat, isTurned: story.isTurned, keepsRoom: !wordsLead)
      .id(story.beat)
  }

  /// As large as on main, and smaller on a short screen, so both lines show over the bar at the
  /// default text size. `aroundPicture` is what the bars, the wait's line and two lines of two rows
  /// take.
  private var em: CGFloat {
    guard windowWidth > 0, windowHeight > 0 else { return 16 }
    let aroundPicture = 390.0
    return max(9, min(16, windowWidth * 0.045, (windowHeight - aroundPicture) / 22))
  }

  private var onward: LocalizedStringResource {
    story.isTurned ? Self.next : story.beat.action
  }

  private func press() {
    act {
      hasPressed = true
      story.press()

      if story.phase == .open {
        announcePolitely(String(localized: story.isTurned ? story.beat.here : story.beat.usual))
      }
    }
  }

  private func act(_ action: () -> Void) {
    guard touches?.ignoresPress(.now) != true, wait?.ignoresPress() != true else { return }
    touches?.pressed()
    action()
  }

  private static var next: LocalizedStringResource {
    LocalizedStringResource(
      "Next", table: "HowItWorks",
      comment: "[navigation-action] Goes to the next moment of how a plan works")
  }

  private static var done: LocalizedStringResource {
    LocalizedStringResource(
      "Done", table: "HowItWorks",
      comment: "[button] Leaves the story of how a plan works after its last moment")
  }
}

extension HowItWorks where WaitAction == EmptyView {
  init(story: PlanStory, facts: PlanStoryFacts) {
    self.init(story: story, facts: facts, wait: nil) { EmptyView() }
  }
}

extension LocalizedStringResource {
  static var howItWorks: LocalizedStringResource {
    LocalizedStringResource(
      "How it works", table: "HowItWorks",
      comment: "Opens a few drawings that tell how the learner's study plan works.")
  }
}

/// A drawing that takes a press without giving way, since the card it brings is the answer.
private struct StillButtonStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.contentShape(.rect)
  }
}

/// How it usually goes, quiet once turned, and how it goes here.
private struct BeatLines: View {
  let beat: PlanBeat
  let isTurned: Bool
  /// The second line has its room before it shows, so nothing under it moves.
  let keepsRoom: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      line(beat.usual)
        .foregroundStyle(isTurned ? .mutedForeground : Color(.foreground))

      if isTurned || keepsRoom {
        line(beat.here)
          .foregroundStyle(Color(.foreground))
          .opacity(isTurned ? 1 : 0)
          .accessibilityHidden(!isTurned)
      }
    }
    .animation(.easeOut(duration: 0.15), value: isTurned)
    .accessibilityElement(children: .combine)
    .accessibilityAddTraits(.isHeader)
  }

  private func line(_ words: LocalizedStringResource) -> some View {
    Text(words)
      .typeStyle(.pageTitle)
      .wholeWords(String(localized: words), in: .pageTitle, balanced: true)
      .fixedSize(horizontal: false, vertical: true)
  }
}

/// The one thing being written, or ready, beside the learner's place in the story.
private struct StoryTop: View {
  let story: PlanStory
  let wait: PlanStoryWait?

  var body: some View {
    AccessibilityStack(spacing: 16, stackedSpacing: 12) {
      if let wait {
        TimelineView(.periodic(from: .now, by: 1)) { context in
          StoryWaitLine(wait: wait, step: wait.step(context.date))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }

      StepDots(
        current: story.index, total: story.beats.count, width: wait == nil ? nil : 64)
    }
  }
}

private struct StoryWaitLine: View {
  let wait: PlanStoryWait
  let step: GuideStep

  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .subheadline) private var mark = 28.0

  var body: some View {
    HStack(spacing: 10) {
      if wait.isReady {
        ReadyMark(arrives: wait.arrives, symbol: step.symbol, size: 28)
      } else {
        GoalRing(share: step.share, size: mark, isKey: true, turns: step.turns) { EmptyView() }
          .accessibilityHidden(true)
      }

      AccessibilityStack(alignment: .firstTextBaseline, spacing: 8, stackedSpacing: 2) {
        step.title
          .typeStyle(.rowTitle)
          .foregroundStyle(Color(.foreground))
          .lineLimit(isStacked ? nil : 1)

        if !wait.isReady, let minutes = step.minutes {
          Text(
            "about \(studyDuration(minutes: minutes))", tableName: "HowItWorks",
            comment: "How long is left of a short wait, such as about 2 min."
          )
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
          .lineLimit(isStacked ? nil : 1)
          .layoutPriority(1)
        }
      }
    }
    .accessibilityElement(children: .combine)
  }
}
