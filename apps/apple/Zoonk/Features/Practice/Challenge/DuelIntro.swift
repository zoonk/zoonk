import SwiftUI

extension Components.Schemas.Challenge {
  /// A phase's fight or the week's, as main's `useIsDuelIntro`: a call or a mock has its own intro.
  var isDuelIntro: Bool {
    !mock && call == nil && (kind != .weekly || weeklyActivity == .trickster)
  }
}

/// A weekly bout and a phase's fight are one screen, told apart by the plates and the prize. His
/// theme plays once, for the press that opened a fight the learner can start.
struct DuelIntroStage: View {
  let challenge: Components.Schemas.Challenge
  let soundsEnabled: Bool

  @Environment(\.celebrates) private var celebrates

  private var won: Bool { challenge.status == .done }

  var body: some View {
    Stage(
      title: won
        ? LocalizedStringResource(
          "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
        : LocalizedStringResource(
          "Beat the Trickster", table: "Practice", comment: "Title of a Trickster duel's intro."),
      kicker: challenge.rematch && !won
        ? Text("Rematch", tableName: "Practice", comment: "Over a challenge's second go") : nil
    ) {
      him
        .frame(width: DuelArtSize.object, height: DuelArtSize.object)
    } readouts: {
      VStack(spacing: 24) {
        shield
        prize
      }
    }
    .task {
      guard celebrates, challenge.status == .ready, challenge.waitReason == nil else { return }
      Sounds.shared.play(.theme, silent: !soundsEnabled)
    }
  }

  @ViewBuilder private var him: some View {
    if won {
      CharacterActor(art: TricksterArt(cracks: 2), expression: .defeated)
    } else if challenge.status == .tried, let result = challenge.result,
      let passMark = challenge.passMark
    {
      CharacterActor(
        art: TricksterArt(
          cracks: TricksterCharacter.cracks(right: result.correct, passMark: passMark)),
        expression: .smug)
    } else {
      CharacterActor(
        art: TricksterArt(), expression: .sly,
        reaction: celebrates ? ActReaction(act: .sly) : nil)
    }
  }

  @ViewBuilder private var shield: some View {
    if let passMark = challenge.passMark, passMark > 0, let questions = challenge.questions,
      questions > 0
    {
      let landed =
        won ? passMark : challenge.status == .tried ? (challenge.result?.correct ?? 0) : 0
      let chances = questions - passMark + 1
      let missed = challenge.result.map { min($0.total - $0.correct, chances) } ?? 0

      VStack(spacing: 8) {
        HStack(spacing: 12) {
          TricksterShieldPlates(broken: landed, segments: passMark, size: .band)
            .frame(maxWidth: .infinity)
            .accessibilityHidden(landed == 0)
          TricksterShieldRings(misses: missed, chances: chances, size: .band)
            .accessibilityHidden(missed == 0)
        }

        Group {
          if won, let result = challenge.result {
            Text(DuelCopy.rightOf(result.correct, total: result.total))
          } else {
            Text(winLine(passMark: passMark, chances: chances))
          }
        }
        .frame(maxWidth: .infinity)
        .multilineTextAlignment(.center)
        .typeStyle(.body)
        .monospacedDigit()
        .foregroundStyle(.mutedForeground)
      }
      .frame(maxWidth: 288)
    }
  }

  @ViewBuilder private var prize: some View {
    let points = challenge.reward.brainPower

    if !won, points > 0 {
      Label {
        Text(verbatim: "+\(points.formatted(.number.locale(.appLanguage)))")
      } icon: {
        Image(systemName: "brain")
      }
      .labelStyle(.titleAndIcon)
      .typeStyle(.readout)
      .foregroundStyle(.brainText)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(
        Text(
          "+\(points) Brain Power", tableName: "Practice",
          comment: "A challenge's Brain Power reward."))
    }
  }

  /// Main's `useWinLine`: names both rows the meter draws, the plates to break and the misses that
  /// lose, never the question total.
  private func winLine(passMark: Int, chances: Int) -> LocalizedStringResource {
    (challenge.recordings ?? 0) > 0
      ? LocalizedStringResource(
        "\(passMark) right to win, \(chances) misses lose, on recordings", table: "Practice",
        locale: .appLanguage,
        comment:
          "Under a duel's meter of shield plates and miss rings, before it starts: how many right answers win and how many wrong answers lose, against the Trickster. The questions are recordings to listen to."
      )
      : LocalizedStringResource(
        "\(passMark) right to win, \(chances) misses lose", table: "Practice",
        locale: .appLanguage,
        comment:
          "Under a duel's meter of shield plates and miss rings, before it starts: how many right answers win and how many wrong answers lose, against the Trickster."
      )
  }
}
