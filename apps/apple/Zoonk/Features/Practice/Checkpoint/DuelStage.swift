import SwiftUI

enum DuelStageSize {
  /// Main's stage object keeps its size at every text size, so the words get the room.
  static let object: CGFloat = 176
}

extension TypeStyle {
  /// Main's stage title at large widths (`lg:text-5xl`).
  static let wideStageTitle = TypeStyle(
    size: 48, relativeTo: .largeTitle, weight: .semibold, tracking: -0.03, lineHeight: 1.1)
  /// Main's stage readout at large widths (`lg:[--readout-size:3.5rem]`).
  static let wideStageReadout = TypeStyle(
    size: 56, relativeTo: .largeTitle, weight: .semibold, tracking: -0.04, isTabular: true)
}

/// Main's stage at `lg`: a regular width and height, where the stage's type and room grow.
private struct StageIsWide: ViewModifier {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let apply: (Bool) -> TypeStyle

  func body(content: Content) -> some View {
    content.typeStyle(apply(width == .regular && height == .regular))
  }
}

extension View {
  /// A stage readout's number: 40 on a phone, 56 on a wide stage.
  func stageReadoutStyle() -> some View {
    modifier(StageIsWide { $0 ? .wideStageReadout : .momentReadout })
  }
}

/// Main's stage: one object, its title, then what it holds, centered on the page.
struct DuelStage<Object: View, Readouts: View>: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  let title: Text
  let titleWords: String?
  /// A word over the title, such as "Rematch".
  let kicker: Text?
  let object: Object
  let readouts: Readouts

  init(
    title: some PageTitleSource, kicker: Text? = nil, @ViewBuilder object: () -> Object,
    @ViewBuilder readouts: () -> Readouts
  ) {
    self.title = title.pageTitleText
    self.titleWords = title.pageTitleWords
    self.kicker = kicker
    self.object = object()
    self.readouts = readouts()
  }

  var body: some View {
    VStack(spacing: isWide ? 40 : 24) {
      object
        .frame(maxWidth: .infinity)
        .accessibilityHidden(true)

      VStack(spacing: 12) {
        if let kicker {
          Chip(kicker)
        }

        title
          .typeStyle(titleStyle)
          .multilineTextAlignment(.center)
          .wholeWords(titleWords, in: titleStyle, alignment: .center)
          .accessibilityAddTraits(.isHeader)
      }

      readouts
    }
    .frame(maxWidth: .infinity)
  }

  private var isWide: Bool { width == .regular && height == .regular }

  private var titleStyle: TypeStyle { isWide ? .wideStageTitle : .heroTitle }
}

/// Main's stage `Readout`: a drawn value over its words.
struct StageReadout<Value: View>: View {
  let label: Text
  @ViewBuilder let value: Value

  var body: some View {
    VStack(spacing: 8) {
      ZStack {
        Text(verbatim: "0")
          .stageReadoutStyle()
          .hidden()
        value
      }
      .frame(minHeight: 44)
      .accessibilityHidden(true)
      label
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
    }
    .accessibilityElement(children: .combine)
  }
}

/// A row of stage readouts; a line that must stand alone (a rematch) takes a row of its own.
struct StageReadouts<Content: View>: View {
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  @ViewBuilder let content: Content

  var body: some View {
    FlowLayout(
      spacing: width == .regular && height == .regular ? 56 : 32, alignment: .top,
      rowAlignment: .center, rowSpacing: 16
    ) {
      content
    }
    .frame(maxWidth: .infinity)
  }
}

struct StageBrainPower: View {
  let points: Int

  var body: some View {
    StageReadout(
      label: Text(
        "Brain Power", tableName: "Session", comment: "Beside the Brain Power a task earned")
    ) {
      EarnedNumber(value: points)
        .stageReadoutStyle()
        .foregroundStyle(.brainText)
    }
    .accessibilityLabel(
      Text(
        "+\(points) Brain Power", tableName: "Session",
        comment: "Spoken: the Brain Power a task earned"))
  }
}

/// A time as a stage readout, "6 min", never under a minute, its number as large as the Brain
/// Power beside it.
struct StageTimeReadout: View {
  let minutes: Int
  let label: Text

  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibilityWeight
  @Environment(\.horizontalSizeClass) private var width
  @Environment(\.verticalSizeClass) private var height

  var body: some View {
    StageReadout(label: label) {
      BigQuantity.text(studyDuration(minutes: max(1, minutes)), unitFont: unitFont)
        .stageReadoutStyle()
        .foregroundStyle(Color(.foreground))
    }
  }

  /// Main's `max(0.45em, 0.8125rem)` beside the readout.
  private var unitFont: Font {
    BigQuantity.unitFont(
      dynamicTypeSize: dynamicTypeSize, legibilityWeight: legibilityWeight,
      beside: width == .regular && height == .regular ? .wideStageReadout : .momentReadout)
  }
}

struct DuelRematch: Equatable {
  let passed: Bool
  let title: String
}

struct DuelShowdownFacts: Equatable {
  let answered: Int
  let badge: Bool
  /// The prize on a win, the learner's own answers' Brain Power on a loss.
  let brainPower: Int
  let correct: Int
  let outcome: DuelDecision
  let passMark: Int
  let rematch: DuelRematch?
}

/// The fight's ending: it plays once, for the press that finished it, and a result read back later
/// is still and silent.
struct DuelShowdown: View {
  let facts: DuelShowdownFacts
  let buddy: BuddyLook
  let arrives: Bool
  let soundsEnabled: Bool

  @Environment(\.celebrates) private var celebrates
  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.scenePhase) private var scenePhase
  @State private var played = false
  @ScaledMetric(relativeTo: .body) private var wideShield = 144.0
  @ScaledMetric(relativeTo: .body) private var narrowShield = 96.0

  private let size = DuelStageSize.object

  private var plays: Bool { arrives && celebrates }

  /// Beside two other readouts on a phone the plates are narrower, so the row holds.
  private var shieldWidth: CGFloat {
    let won = facts.outcome == .won
    let third = won ? facts.badge : facts.rematch != nil
    let crowded = facts.brainPower > 0 && third && sizeClass == .compact

    return min(crowded ? narrowShield : wideShield, 320)
  }

  var body: some View {
    let won = facts.outcome == .won

    DuelStage(
      title: won
        ? LocalizedStringResource(
          "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
        : LocalizedStringResource(
          "Not this time", table: "Practice", comment: "A lost Trickster duel.")
    ) {
      HStack(alignment: .bottom, spacing: 4) {
        if won {
          BuddyFigure(
            look: buddy, height: size * 0.55, expression: .happy,
            reaction: plays ? ActReaction(act: .cheer, delay: .beat * 2) : nil)
        }

        CharacterActor(
          art: TricksterArt(
            cracks: won
              ? 2 : TricksterCharacter.cracks(right: facts.correct, passMark: facts.passMark)),
          expression: won ? .defeated : .smug,
          reaction: plays ? ActReaction(act: won ? .defeat : .triumph) : nil
        )
        .frame(width: size, height: size)
        .overlay(alignment: .topLeading) {
          if won, plays {
            Burst(color: .warning, delay: .beat)
              .position(x: size * 0.18, y: size * 0.73)
              .frame(width: size, height: size)
          }
        }
      }
    } readouts: {
      StageReadouts {
        if facts.brainPower > 0 {
          StageBrainPower(points: facts.brainPower)
        }

        StageReadout(label: Text(shieldLabel)) {
          TricksterShieldPlates(
            broken: won ? facts.passMark : facts.correct, segments: facts.passMark, size: .band
          )
          .frame(width: shieldWidth)
        }

        if won, facts.badge {
          StageReadout(
            label: Text(
              "Trap hunter badge", tableName: "Practice",
              comment: "A badge for catching the Trickster's traps.")
          ) {
            TrapHunterMark()
              .foregroundStyle(.warningText)
              .frame(width: 44, height: 44)
              .background(Color.warning.opacity(0.25), in: .circle)
          }
        }
      }

      if !won, let rematch = facts.rematch {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
          Image(systemName: rematch.passed ? "checkmark" : "arrow.counterclockwise")
            .accessibilityHidden(true)
          Text(rematch.title)
            .multilineTextAlignment(.center)
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }
    }
    .task(id: scenePhase == .active) {
      guard plays, scenePhase == .active, !played, !Task.isCancelled else { return }
      played = true

      guard let impacts = Sounds.shared.play(won ? .shatter : .encore, silent: !soundsEnabled)
      else { return }

      await withTaskCancellationHandler {
        await impacts.value
      } onCancel: {
        impacts.cancel()
      }
    }
  }

  private var shieldLabel: LocalizedStringResource {
    facts.outcome == .won
      ? DuelCopy.rightOf(facts.correct, total: facts.answered)
      : LocalizedStringResource(
        "\(facts.correct) of \(facts.passMark) to win", table: "Practice",
        comment:
          "Under the shield of a lost quiz duel: the right answers the learner gave, of the number needed to win."
      )
  }
}

/// Main's search-check: a magnifier with a check in its lens, which SF Symbols doesn't draw.
private struct TrapHunterMark: View {
  var body: some View {
    Image(systemName: "magnifyingglass")
      .font(.system(size: 20, weight: .medium))
      .overlay {
        Image(systemName: "checkmark")
          .font(.system(size: 7, weight: .heavy))
          .offset(x: -1.5, y: -1.5)
      }
  }
}
