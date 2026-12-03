import SwiftUI

enum DuelArtSize {
  /// Main's stage object keeps its size at every text size, so the words get the room.
  static let object: CGFloat = 176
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

  private let size = DuelArtSize.object

  private var plays: Bool { arrives && celebrates }

  private var lossShieldWidth: CGFloat {
    let crowded = facts.brainPower > 0 && facts.rematch != nil && sizeClass == .compact
    return min(crowded ? narrowShield : wideShield, 320)
  }

  var body: some View {
    let won = facts.outcome == .won

    Stage(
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
          if won {
            AnswerMarks(
              marks: (0..<facts.answered).map { $0 < facts.correct ? .right : .wrong },
              leavesMissesEmpty: true
            )
            .accessibilityHidden(true)
          } else {
            TricksterShieldPlates(broken: facts.correct, segments: facts.passMark, size: .band)
              .frame(width: lossShieldWidth)
          }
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
