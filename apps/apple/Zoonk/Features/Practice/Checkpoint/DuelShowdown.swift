import SwiftUI

enum DuelArtSize {
  /// Main's stage object keeps its size at every text size, so the words get the room.
  static let object: CGFloat = 176
}

/// What became of a lost fight: won on a later try, or free to fight again from its own page.
enum DuelRematch: Equatable {
  case won
  case open(planItemID: String)
}

struct DuelShowdownFacts: Equatable {
  let answered: Int
  let badge: Bool
  let brainPower: Int
  let correct: Int
  let outcome: DuelDecision
  let passMark: Int
  let rematch: DuelRematch?
  /// The challenges won once this win counted; nil in a story told before they were counted.
  var wins: Int?
  var prizeBrainPower: Int?
}

/// The fight's ending: it plays once, for the press that finished it, and a result read back later
/// is still and silent.
struct DuelShowdown: View {
  let facts: DuelShowdownFacts
  let buddy: BuddyLook
  let arrives: Bool
  let soundsEnabled: Bool

  @Environment(AppRouter.self) private var router
  @Environment(\.celebrates) private var celebrates
  @Environment(\.scenePhase) private var scenePhase
  @State private var played = false

  private var size: CGFloat {
    facts.outcome == .won ? min(128, DuelArtSize.object) : DuelArtSize.object
  }

  private var plays: Bool { arrives && celebrates }

  var body: some View {
    let won = facts.outcome == .won

    Stage(title: DuelCopy.decisionLine(facts.outcome)) {
      HStack(alignment: .bottom, spacing: 4) {
        if won {
          BuddyFigure(
            look: buddy, height: size, expression: .happy,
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

        let target = Text("\(facts.passMark) right to win", tableName: "Practice")
        StageReadout(label: target) {
          Text(
            verbatim:
              "\(facts.correct.formatted(.number.locale(.appLanguage)))/\(facts.passMark.formatted(.number.locale(.appLanguage)))"
          )
          .stageReadoutStyle()
        }
        .accessibilityLabel(Text(DuelCopy.rightOf(facts.correct, total: facts.answered)))
        .accessibilityValue(target)

        if won, facts.badge {
          ChallengeWinsReadout(wins: facts.wins, lands: plays)
        }
      }

      if let bonus = facts.prizeBrainPower, bonus > 0 {
        StageReadouts {
          earning(Text("Win bonus", tableName: "Practice"), points: bonus)
          earning(Text("Answers", tableName: "Mock"), points: facts.brainPower - bonus)
        }
      }

      if !won, let rematch = facts.rematch {
        switch rematch {
        case .won:
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            Image(systemName: "checkmark")
              .accessibilityHidden(true)
            Text(
              "You won the rematch", tableName: "Practice",
              comment: "A lost Trickster duel was won on a later try."
            )
            .multilineTextAlignment(.center)
          }
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
        case .open(let planItemID):
          Button {
            router.open(.challenge(planItemId: planItemID))
          } label: {
            Label {
              Text(
                "Rematch", tableName: "Today",
                comment:
                  "A second go at the Trickster, the character a phase's challenge is against")
            } icon: {
              Image(systemName: "figure.fencing")
            }
          }
          .buttonStyle(.outline)
          .controlSize(.small)
        }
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

  private func earning(_ source: Text, points: Int) -> some View {
    let amount = Text("+\(points) Brain Power", tableName: "Practice")
    return StageReadout(label: source, compact: true) {
      amount
        .typeStyle(.body)
        .fontWeight(.semibold)
        .foregroundStyle(.brainText)
    }
    .accessibilityLabel(source)
    .accessibilityValue(amount)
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
