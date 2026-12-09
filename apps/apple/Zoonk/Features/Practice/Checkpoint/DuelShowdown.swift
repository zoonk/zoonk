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

  @Environment(AppRouter.self) private var router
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
        : lostTitle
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

        if won {
          StageReadout(label: Text(DuelCopy.rightOf(facts.correct, total: facts.answered))) {
            AnswerMarks(marks: (0..<facts.answered).map { $0 < facts.correct ? .right : .wrong })
              .accessibilityHidden(true)
          }
        } else if facts.correct > 0 {
          StageReadout(
            label: Text(
              "Right answers", tableName: "Practice",
              comment:
                "[raw-count] Under the checks of the right answers in a quiz duel the learner didn't win."
            )
          ) {
            AnswerMarks(marks: Array(repeating: .right, count: facts.correct))
              .accessibilityHidden(true)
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

      if !won {
        Text(
          "\(facts.passMark) right to win", tableName: "Practice",
          comment: "Under a quiz duel the learner didn't win: how many right answers win it."
        )
        .typeStyle(.body)
        .foregroundStyle(.mutedForeground)
        .multilineTextAlignment(.center)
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
              Image(systemName: "arrow.counterclockwise")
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

  /// What the learner got right, said as something earned.
  private var lostTitle: LocalizedStringResource {
    facts.correct > 0
      ? LocalizedStringResource(
        "\(facts.correct) right answers", table: "Practice",
        comment:
          "The title after a quiz duel the learner didn't win: what they got right, said as something earned."
      )
      : LocalizedStringResource("Not this time", table: "Practice")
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
