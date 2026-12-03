import SwiftUI

enum DuelCopy {
  static func decisionLine(_ decision: DuelDecision) -> LocalizedStringResource {
    decision == .won
      ? LocalizedStringResource(
        "Shield broken", table: "Practice",
        comment:
          "In a quiz duel against a character called the Trickster: the learner's last right answer just broke the Trickster's shield, so the learner won."
      )
      : LocalizedStringResource(
        "Its shield held", table: "Practice",
        comment:
          "In a quiz duel against a character called the Trickster: the learner ran out of misses before breaking the Trickster's shield, so the Trickster won. Don't give the Trickster a gender where your language can avoid it."
      )
  }

  static func word(isCorrect: Bool) -> LocalizedStringResource {
    isCorrect
      ? LocalizedStringResource(
        "Hit!", table: "Practice",
        comment:
          "In a quiz duel against a character called the Trickster: the learner's right answer hit the Trickster's shield. One short word, as in a game."
      )
      : LocalizedStringResource(
        "Blocked", table: "Practice",
        comment:
          "In a quiz duel against a character called the Trickster: the learner's answer was wrong, so the Trickster's shield blocked it. One short word, as in a game."
      )
  }

  static func count(isCorrect: Bool, state: CheckpointDuelState) -> String {
    isCorrect
      ? String(
        localized: "\(state.plates - state.broken) more to win", table: "Practice",
        locale: .appLanguage,
        comment: "In a quiz duel against the Trickster: right answers still needed to win.")
      : String(
        localized: "\(state.chances - state.misses) more and the Trickster wins", table: "Practice",
        locale: .appLanguage,
        comment:
          "In a quiz duel against a character called the Trickster: how many more wrong answers from the learner make the Trickster win. The number is drawn large wherever the sentence puts it."
      )
  }
}

/// A fight's answer is a beat of the fight: no "Correct" or "Not quite", and never the right
/// answer, which waits for the end. He reacts beside the shield it hit.
struct DuelBand: View {
  let state: CheckpointDuelState
  let isCorrect: Bool

  @Environment(\.verdictBarIsShort) private var isShort

  var body: some View {
    let beat: DuelBeat = isCorrect ? .hit : .block
    let size: CGFloat = isShort ? 64 : 128

    VerdictBar(tone: isCorrect ? .right : .wrong) {
      HStack(spacing: 16) {
        CharacterActor(
          art: TricksterArt(
            cracks: TricksterCharacter.cracks(right: state.broken, passMark: state.plates)),
          expression: .sly,
          reaction: ActReaction(act: isCorrect ? .flinch : .smug)
        )
        .frame(width: size, height: size)

        VStack(alignment: .leading, spacing: isShort ? 6 : 12) {
          HStack(spacing: 8) {
            Text(DuelCopy.word(isCorrect: isCorrect))
              .typeStyle(.verdictWord)
              .foregroundStyle(isCorrect ? VerdictTone.right.words : VerdictTone.wrong.words)
              .accessibilityAddTraits(.isHeader)
              .frame(maxWidth: .infinity, alignment: .leading)

            if isCorrect, state.streak >= 2 {
              VerdictBarStreak(count: state.streak)
                .typeStyle(.meta.weight(.medium))
                .foregroundStyle(.mutedForeground)
            }
          }

          Group {
            if isCorrect {
              TricksterShieldPlates(
                broken: state.broken, segments: state.plates, size: .band, beat: beat)
            } else {
              TricksterShieldRings(
                misses: state.misses, chances: state.chances, size: .band, beat: beat)
            }
          }
          .accessibilityHidden(true)

          if let decision = state.decision {
            Text(DuelCopy.decisionLine(decision))
              .typeStyle(.section)
              .foregroundStyle(Color(.foreground))
          } else {
            BigQuantity(DuelCopy.count(isCorrect: isCorrect, state: state))
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    // Each answer's band is a new beat, so his act plays again.
    .id(state.verdicts.count)
  }
}

extension DuelCopy {
  static func rightOf(_ correct: Int, total: Int) -> LocalizedStringResource {
    LocalizedStringResource(
      "\(correct) of \(total) right", table: "Practice",
      comment: "How a won challenge went, as in “8 of 10 right”.")
  }
}
