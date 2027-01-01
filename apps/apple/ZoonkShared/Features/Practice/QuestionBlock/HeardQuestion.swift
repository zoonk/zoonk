import SwiftUI

/// What a child who doesn't read yet sees and hears, its `answers` in the order of the question's
/// options.
struct AskedByVoice: Hashable, Sendable, Decodable {
  struct Answer: Hashable, Sendable, Decodable {
    let audioUrl: URL
    let picture: PracticeImage
    /// Nil in a test, which never says whether an answer was right.
    let reasonAudioUrl: URL?
  }

  let answers: [Answer]
  let audioUrl: URL
  /// Things on the picture to count with a finger, in counting order.
  let count: [StepVoice.Counted]
  let words: String?
}

/// What was right, once it was checked: `rightIndex` is nil when nobody knows, and `reason` is of
/// what was picked.
struct HeardOutcome: Hashable {
  let isCorrect: Bool
  let rightIndex: Int?
  let reason: String
}

/// A question of a practice or a test in its lesson's own screen: a voice asks it and names what's
/// touched, and says why once there's an `outcome`. Until then nothing on it tells which answer is
/// right.
@MainActor
struct HeardQuestion {
  let question: PracticeQuestion
  let heard: AskedByVoice
  let picked: Int?
  var outcome: HeardOutcome?
  var isLocked = false
  @Binding var cantListen: Bool
  let pick: (Int) -> Void

  var stimulus: some View { screen(.screen) }
  var response: some View { screen(.turn) }

  private func screen(_ part: LessonStepPart) -> some View {
    HeardStepView(
      step: question.screen(heard, outcome), context: context, isFixing: false, isReviewing: false,
      part: part, cantListen: $cantListen
    )
    // Its pictures are its own, and never the last question's until they load.
    .id(question.itemId)
  }

  private var context: LessonStepContext {
    LessonStepContext(
      lessonId: "",
      answer: picked.map { .check(optionId: "\($0)") },
      result: outcome.map {
        LessonStepResult(
          isCorrect: $0.isCorrect, answerText: nil, correctAnswer: nil, feedback: nil)
      },
      isLocked: isLocked, waitsForPicture: false,
      select: { answer in
        if case .check(let id) = answer, let index = Int(id) { pick(index) }
      },
      resolveSpoken: { _ in }, check: nil, complete: { _ in })
  }
}

extension PracticeQuestion {
  /// As its lesson's screen takes it. Each answer goes by its place.
  fileprivate func screen(_ heard: AskedByVoice, _ outcome: HeardOutcome? = nil) -> LessonStep {
    let answers = heard.answers.enumerated().map { ("\($0)", $1) }

    return LessonStep(
      id: itemId, position: 0, image: image.map(LessonStepImage.init),
      optionPictures: Dictionary(
        uniqueKeysWithValues: answers.map { ($0, LessonStepImage($1.picture)) }),
      voice: StepVoice(
        audioUrl: heard.audioUrl, count: heard.count,
        options: Dictionary(
          uniqueKeysWithValues: answers.map {
            ($0, .init(audioUrl: $1.audioUrl, reasonAudioUrl: $1.reasonAudioUrl))
          })),
      content: .check(
        CheckContent(
          question: question,
          options: options.enumerated().map { index, name in
            .init(
              id: "\(index)", isCorrect: index == outcome?.rightIndex,
              reason: outcome?.reason ?? "", text: name)
          },
          heard: HeardWriting(words: heard.words))))
  }
}

extension LessonStepImage {
  fileprivate init(_ image: PracticeImage) {
    self.init(id: "", url: image.url, alt: image.alt, width: image.width, height: image.height)
  }
}

extension View {
  /// Around a run of questions: says the one in view as it opens, and has every clip and picture here
  /// if the signal goes. Nothing happens where none of them is heard.
  func saysQuestions(
    _ questions: [PracticeQuestion], current: PracticeQuestion?, cantListen: Bool
  ) -> some View {
    modifier(QuestionVoice(questions: questions, current: current, cantListen: cantListen))
  }
}

private struct QuestionVoice: ViewModifier {
  /// Two questions may open with the same words.
  private struct Opening: Equatable {
    let id: String?
    let url: URL?
  }

  @Environment(\.lessonAudio) private var audio
  @Environment(\.imageLoader) private var images
  @State private var prompt = LessonPromptAudio()
  @State private var page = CGSize.zero
  @State private var screenHeight = CGFloat.infinity

  let questions: [PracticeQuestion]
  let current: PracticeQuestion?
  let cantListen: Bool

  private var opening: Opening {
    Opening(id: current?.itemId, url: cantListen ? nil : current?.heard?.audioUrl)
  }

  func body(content: Content) -> some View {
    content
      .environment(prompt)
      .environment(\.lessonScreenHeight, screenHeight)
      .environment(\.lessonPageHeight, page.height > 0 ? page.height : .infinity)
      .onGeometryChange(for: CGSize.self) {
        $0.size
      } action: {
        page = $0
      }
      .onGeometryChange(for: CGFloat.self) {
        $0.size.height + $0.safeAreaInsets.top + $0.safeAreaInsets.bottom
      } action: {
        screenHeight = $0
      }
      .onChange(of: opening, initial: true) { _, opening in
        prompt.enter(prompt: opening.url, audio: audio)
      }
      .onDisappear { prompt.enter(prompt: nil, audio: audio) }
      .task(id: questions.map(\.itemId)) { await keep() }
  }

  private func keep() async {
    let steps = questions.compactMap { question in question.heard.map { question.screen($0) } }
    guard !steps.isEmpty else { return }
    await audio.keep(steps.flatMap { $0.voice?.urls ?? [] })

    for picture in steps.flatMap(HeardPicture.all(of:)) {
      await images?.keep(picture)
    }
  }
}
