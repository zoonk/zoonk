import SwiftUI

/// Main's stage: one object, its title, then what it holds, centered on the page.
struct DuelStage<Object: View, Readouts: View>: View {
  let title: Text
  /// A word over the title, such as "Rematch".
  var kicker: Text?
  @ViewBuilder let object: Object
  @ViewBuilder let readouts: Readouts

  var body: some View {
    VStack(spacing: 24) {
      object
        .frame(maxWidth: .infinity)
        .accessibilityHidden(true)

      VStack(spacing: 12) {
        if let kicker {
          Chip(kicker)
        }

        title
          .typeStyle(.heroTitle)
          .multilineTextAlignment(.center)
          .accessibilityAddTraits(.isHeader)
      }

      readouts
    }
    .frame(maxWidth: .infinity)
  }
}

/// Main's stage `Readout`: a drawn value over its words.
struct StageReadout<Value: View>: View {
  let label: Text
  @ViewBuilder let value: Value

  var body: some View {
    VStack(spacing: 8) {
      value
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
  @ViewBuilder let content: Content

  var body: some View {
    FlowLayout(spacing: 32, alignment: .top, rowAlignment: .center, rowSpacing: 16) {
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
        .typeStyle(.momentReadout)
        .foregroundStyle(.brainText)
    }
    .accessibilityLabel(
      Text(
        "+\(points) Brain Power", tableName: "Session",
        comment: "Spoken: the Brain Power a task earned"))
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
  @ScaledMetric(relativeTo: .largeTitle) private var size = 176.0

  private var plays: Bool { arrives && celebrates }

  var body: some View {
    let won = facts.outcome == .won

    DuelStage(
      title: Text(
        won
          ? LocalizedStringResource(
            "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
          : LocalizedStringResource(
            "Not this time", table: "Practice", comment: "A lost Trickster duel."))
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
          .frame(width: facts.passMark > 6 ? 168 : 120)
        }

        if won, facts.badge {
          StageReadout(
            label: Text(
              "Trap hunter badge", tableName: "Practice",
              comment: "A badge for catching the Trickster's traps.")
          ) {
            Image(systemName: "checkmark.magnifyingglass")
              .font(.title3.weight(.medium))
              .foregroundStyle(.warningText)
              .frame(width: 44, height: 44)
              .background(Color.warning.opacity(0.25), in: .circle)
          }
        }
      }

      if !won, let rematch = facts.rematch {
        Label {
          Text(rematch.title)
        } icon: {
          Image(systemName: rematch.passed ? "checkmark" : "arrow.counterclockwise")
        }
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
      }
    }
    .task {
      guard plays else { return }
      Sounds.shared.play(won ? .shatter : .encore, silent: !soundsEnabled)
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
