import SwiftUI

/// The card being played, kept by the visit so the strip's other view and the bar act on the same one.
struct DealtCard: Equatable {
  let deck: WarmUpDeck
  let position: Int
  let picked: String?

  var card: WarmUpCard { deck.cards[position] }
  var hasNext: Bool { position + 1 < deck.cards.count }
}

extension WaitVisit {
  /// Nil while there's no card: no deck yet, or every card was guessed this app session.
  func dealtCard(deck: WarmUpDeck?, firstUnguessed: Int) -> DealtCard? {
    guard let deck else {
      return nil
    }

    let dealt = dealt?.deckID == deck.id ? dealt : nil
    let position = dealt?.card ?? firstUnguessed

    guard deck.cards.indices.contains(position) else {
      return nil
    }

    return DealtCard(deck: deck, position: position, picked: dealt?.picked)
  }
}

/// Main's `WaitQuizCard`: a guess while the learner waits, a side game apart from their course,
/// built like a lesson's question. Once what they wait for is ready they can still answer this card
/// and read its reveal, but no new card is dealt.
struct WaitQuiz: View {
  let dealt: DealtCard
  var goalID: String?

  @Environment(WarmUpStore.self) private var warmUps
  @Environment(WaitVisit.self) private var visit
  @AccessibilityFocusState private var focusesQuestion: Bool

  var body: some View {
    let card = dealt.card

    Section {
      VStack(alignment: .leading, spacing: 8) {
        Chip(
          Text(
            "Quiz while you wait", tableName: "Onboarding",
            comment:
              "Eyebrow over a question shown while the learner waits for their course. The quiz is a short side game of questions shown while the learner waits for their course. Use the same word for it in every string about it."
          ))

        Text(card.question)
          .typeStyle(.question)
          .accessibilityAddTraits(.isHeader)
          .accessibilityFocused($focusesQuestion)
          .sensoryFeedback(trigger: dealt.picked) { _, picked in picked == nil ? nil : .selection }
      }
      .listRowBackground(Color.clear)

      VStack(spacing: 10) {
        ForEach(Array(card.options.enumerated()), id: \.element.id) { index, option in
          AnswerOption(
            marker: index + 1, isPicked: option.id == dealt.picked, result: result(option),
            isGuessed: true, isLocked: dealt.picked != nil,
            text: RichInline(text: AttributedString(option.text))
          ) {
            guess(option)
          }
        }
      }
      .listRowBackground(Color.clear)

      if dealt.picked == nil {
        Text(
          "Just for fun. Your answers don't count.", tableName: "Onboarding",
          comment:
            "Under a quiz question shown while the learner waits for their course: a guess never counts. The quiz is a short side game of questions shown while the learner waits for their course. Use the same word for it in every string about it."
        )
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
        .listRowBackground(Color.clear)
      }
    }
    .listRowSeparator(.hidden)
    .task(id: dealt.deck.id) {
      visit.show(dealt.deck, card: dealt.position)

      if warmUps.claimShown(deckID: dealt.deck.id) {
        UsageAnalytics.track(
          .warmUpShown(
            surface: visit.surface, cardCount: dealt.deck.cards.count, deckID: dealt.deck.id,
            goalID: goalID, at: .now))
      }
    }
    .onChange(of: dealt.position) { focusesQuestion = true }
  }

  private func guess(_ option: WarmUpCard.OptionsPayloadPayload) {
    let card = dealt.card
    let picked = WaitVisit.Dealt(deckID: dealt.deck.id, card: dealt.position, picked: option.id)

    guard visit.guess(picked, cardID: card.id, correct: option.correct) else {
      return
    }

    warmUps.guessed(card: dealt.position, deckID: dealt.deck.id)

    announcePolitely(WaitQuizVerdict.announcement(card: card, pickedID: option.id))
  }

  /// Main's `getResult`: the right answer once answered, and a wrong pick as the learner's guess.
  private func result(_ option: WarmUpCard.OptionsPayloadPayload) -> AnswerOptionResult? {
    guard dealt.picked != nil else {
      return nil
    }

    if option.correct {
      return .right
    }

    return option.id == dealt.picked ? .guess : nil
  }
}

/// Main's `QuizVerdict`: a guess's verdict, placed in the wait's bar as a lesson's is, with the
/// answer when the guess missed it, then the card's reveal.
struct WaitQuizVerdict: View {
  let card: WarmUpCard
  let pickedID: String

  private var right: WarmUpCard.OptionsPayloadPayload? {
    card.options.first { $0.correct }
  }

  var verdict: LessonVerdict {
    LessonVerdict.guess(isRight: right?.id == pickedID)
  }

  var body: some View {
    VerdictBar(tone: verdict.tone) {
      VerdictBarHeader(Text(verdict.title))

      if let right, right.id != pickedID {
        VerdictBarAnswer(text: AttributedString(right.text), spoken: right.text)
      }

      VerdictBarReason { Text(card.reveal) }
    }
  }

  static func announcement(card: WarmUpCard, pickedID: String) -> String {
    let shown = WaitQuizVerdict(card: card, pickedID: pickedID)
    let answer = shown.right.flatMap {
      $0.id == pickedID ? nil : String(localized: "Right answer: \($0.text)", table: "DesignSystem")
    }

    return [String(localized: shown.verdict.title), answer, card.reveal].compactMap { $0 }
      .joinedSentences()
  }
}
