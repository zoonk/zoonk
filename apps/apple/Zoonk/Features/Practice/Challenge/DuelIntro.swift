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
    DuelStage(
      title: Text(
        won
          ? LocalizedStringResource(
            "You beat the Trickster!", table: "Practice", comment: "A won Trickster duel.")
          : LocalizedStringResource(
            "Beat the Trickster", table: "Practice", comment: "Title of a Trickster duel's intro.")
      ),
      kicker: challenge.rematch && !won
        ? Text("Rematch", tableName: "Practice", comment: "Over a challenge's second go") : nil
    ) {
      him
        .frame(width: DuelStageSize.object, height: DuelStageSize.object)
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

      VStack(spacing: 8) {
        TricksterShieldPlates(broken: landed, segments: passMark, size: .band)
          .accessibilityHidden(landed == 0)

        Group {
          if won, let result = challenge.result {
            Text(DuelCopy.rightOf(result.correct, total: result.total))
          } else {
            // Side by side while both fit whole, one over the other at the largest text.
            ViewThatFits(in: .horizontal) {
              HStack(alignment: .firstTextBaseline, spacing: 12) {
                winLine(passMark)
                Spacer(minLength: 0)
                Text(questionsLine(questions))
              }

              VStack(alignment: .leading, spacing: 4) {
                winLine(passMark)
                Text(questionsLine(questions))
              }
              .frame(maxWidth: .infinity, alignment: .leading)
            }
          }
        }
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

  private func winLine(_ passMark: Int) -> Text {
    Text(
      "\(passMark) right to win", tableName: "Practice",
      comment: "Under the Trickster's shield before a duel: the right answers that win it")
  }

  private func questionsLine(_ count: Int) -> LocalizedStringResource {
    (challenge.recordings ?? 0) > 0
      ? LocalizedStringResource(
        "\(count) questions on recordings", table: "Practice", locale: .appLanguage,
        comment: "How many questions a listening Trickster duel asks, each on a recording.")
      : LocalizedStringResource(
        "\(count) questions", table: "Practice", locale: .appLanguage,
        comment: "How many questions a test asks.")
  }
}
