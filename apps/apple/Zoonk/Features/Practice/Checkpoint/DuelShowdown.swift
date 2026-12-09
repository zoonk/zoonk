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
  /// The challenges won once this win counted; nil in a story told before they were counted.
  var wins: Int?
}

/// The fight's ending: it plays once, for the press that finished it, and a result read back later
/// is still and silent.
struct DuelShowdown: View {
  let facts: DuelShowdownFacts
  let buddy: BuddyLook
  let arrives: Bool
  let soundsEnabled: Bool

  @Environment(\.celebrates) private var celebrates
  @Environment(\.scenePhase) private var scenePhase
  @State private var played = false

  private let size = DuelArtSize.object

  private var plays: Bool { arrives && celebrates }

  var body: some View {
    let won = facts.outcome == .won

    Stage(
      title: won
        ? LocalizedStringResource(
          "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
        : LocalizedStringResource(
          "Not this time", table: "Practice")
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

        StageReadout(label: Text(answersLabel)) {
          AnswerMarks(marks: (0..<facts.answered).map { $0 < facts.correct ? .right : .wrong })
            .accessibilityHidden(true)
        }

        if won, facts.badge {
          ChallengeWinsReadout(wins: facts.wins, lands: plays)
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

  private var answersLabel: LocalizedStringResource {
    facts.outcome == .won
      ? DuelCopy.rightOf(facts.correct, total: facts.answered)
      : LocalizedStringResource(
        "\(facts.correct) right, \(facts.answered - facts.correct) misses", table: "Practice",
        comment:
          "Under a lost quiz duel's answer marks: the right answers and the misses, in the words the duel's start used for its rule (\"4 right to win, 2 misses lose\")."
      )
  }
}

/// The Challenge wins medal at the rim this win reached, with the count it reached. A win that
/// reaches a new rim lands it as this readout's beat.
private struct ChallengeWinsReadout: View {
  let wins: Int?
  let lands: Bool

  @ScaledMetric(relativeTo: .largeTitle) private var medal = 44.0

  private var reachesRim: Bool {
    guard let wins else { return false }
    return MedalTier.allCases.contains { $0.reachedAt > 1 && $0.reachedAt == wins }
  }

  var body: some View {
    StageReadout(label: Text(CollectionCopy.challengeWins)) {
      HStack(spacing: 10) {
        ChallengeMedal(tier: MedalTier(wins: wins ?? 1) ?? .bronze)
          .frame(width: medal, height: medal)
          .modifier(LandsRim(lands: lands && reachesRim))

        if let wins {
          Text(wins, format: .number.locale(.appLanguage))
            .stageReadoutStyle()
        }
      }
    }
    .accessibilityValue(wins.map { Text($0, format: .number) } ?? Text(verbatim: ""))
  }
}

private struct LandsRim: ViewModifier {
  let lands: Bool

  func body(content: Content) -> some View {
    if lands {
      content.settles(delay: .beat * 2, from: 0.6)
    } else {
      content
    }
  }
}
