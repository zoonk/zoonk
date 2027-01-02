import SwiftUI
import ZoonkSchoolsAPI

/// Words of a language that come back today, one at a time, and then the lesson they open.
struct LanguageWordsPage: SchoolPage {
  let language: OwnLanguage
  let first: LanguageWord
  /// What follows them. Nil goes back to where they were opened.
  let lessonID: String?

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .lesson }
  var screen: some View { LanguageWords(page: self) }
}

private struct LanguageWords: View {
  private struct Answered {
    let meaning: String
    let result: SchoolSchemas.ReviewLanguageWordsOutput
  }

  @Environment(\.dismiss) private var dismiss
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var word: LanguageWord
  @State private var answered: Answered?
  @State private var picked: String?
  @State private var change = OneChange()

  let page: LanguageWordsPage

  init(page: LanguageWordsPage) {
    self.page = page
    _word = State(initialValue: page.first)
  }

  var body: some View {
    StudyTask(title: page.language.name) {
      QuestionPage(word.text) {
        VStack(spacing: 12) {
          ForEach(Array(word.choices.enumerated()), id: \.element) { index, meaning in
            AnswerOption(
              marker: index + 1, isPicked: (answered?.meaning ?? picked) == meaning,
              result: result(of: meaning), isLocked: answered != nil || change.running != nil,
              text: LessonRichText.typeset(meaning)
            ) {
              answer(meaning)
            }
          }
        }
      }
      .bottomBar(
        note: change.problem == nil ? nil : BarNote(NotSavedLine.words)
      ) {
        if answered != nil {
          BusyButton(isBusy: change.running != nil, action: goOn) {
            Text("Continue", tableName: "Study", comment: "Goes on with work already begun.")
          }
          .buttonStyle(.mainAction)
          .keyboardShortcut(.defaultAction)
        }
      }
    }
    .announcesStatus(
      answered.map {
        $0.meaning == $0.result.correct
          ? String(
            localized: "Right", table: "Study",
            comment: "[answer-status] A question answered right.")
          : $0.result.correct ?? ""
      }
    )
    // Help can open over it, and the answer is there when they're back.
    .onChange(of: isCovered, initial: true) { change.isCovered = isCovered }
    .onDisappear { change.leave() }
  }

  private func result(of meaning: String) -> AnswerOptionResult? {
    guard let answered else { return nil }
    if meaning == answered.result.correct { return .right }
    return meaning == answered.meaning ? .wrong : nil
  }

  private func answer(_ meaning: String) {
    let (student, language, said) = (
      dependencies.student, page.language, WordAnswer(word: word, meaning: meaning)
    )
    picked = meaning
    change.run("answer", said) {
      await student.reviewWords(language, said, opensLesson: page.lessonID != nil, key: $0)
    } then: {
      answered = Answered(meaning: meaning, result: $0)
    }
  }

  private func goOn() {
    guard let next = answered?.result.question else {
      end()
      return
    }

    picked = nil
    answered = nil
    word = next
  }

  private func end() {
    guard let lessonID = page.lessonID else {
      dismiss()
      return
    }

    let student = dependencies.student
    let lesson = UnopenedLesson(
      classSubjectID: page.language.classSubjectID, courseID: page.language.courseID,
      lessonID: lessonID)
    change.run("lesson", lesson) {
      await student.openLesson(lesson, key: $0)
    } then: {
      router.openNext(SchoolLesson(assignmentID: $0))
    }
  }
}

/// A short check of how much of a language somebody knows already. It ends by itself, and says only
/// where they start: their next lesson.
struct LanguageCheckPage: SchoolPage {
  let language: OwnLanguage
  let targetLanguage: String
  let first: LanguageStart

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .lesson }
  var screen: some View { LanguageCheck(page: self) }
}

private struct LanguageCheck: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(\.isCoveredByTask) private var isCovered
  @Environment(\.lessonAudio) private var audio
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var question: LanguageStart
  @State private var picked: Set<Int> = []
  @State private var change = OneChange()

  let page: LanguageCheckPage

  init(page: LanguageCheckPage) {
    self.page = page
    _question = State(initialValue: page.first)
  }

  var body: some View {
    StudyTask(title: page.language.name) {
      QuestionPage(question.prompt) {
        VStack(alignment: .leading, spacing: 12) {
          if let passage = question.passage {
            Text(verbatim: passage)
              .typeStyle(.reading)
              .padding(20)
              .frame(maxWidth: .infinity, alignment: .leading)
              .well()
          }
          if let url = question.audio.flatMap(URL.init) { listen(url) }

          ForEach(Array(question.options.enumerated()), id: \.offset) { index, option in
            AnswerOption(
              marker: index + 1, picks: question.multiple ? .several : .one,
              isPicked: picked.contains(index), isLocked: change.running != nil,
              text: LessonRichText.typeset(option)
            ) {
              pick(index)
            }
          }
        }
      }
      .id(question.id)
      .bottomBar(note: change.problem == nil ? nil : BarNote(NotSavedLine.words)) {
        Button {
          send(.init(questionId: question.id))
        } label: {
          Text("I don’t know", tableName: "Study", comment: "On a button. An answer to a question.")
        }
        .buttonStyle(.outline)
        .disabled(change.running != nil)

        if question.multiple {
          BusyButton(isBusy: change.running != nil) {
            send(.init(answerIndices: picked.sorted(), questionId: question.id))
          } label: {
            Text(
              "Next", tableName: "Study", comment: "[navigation-action] Goes to the next question.")
          }
          .buttonStyle(.mainAction)
          .disabled(picked.isEmpty)
        }
      }
    }
    // Help can open over it, and the answer is there when they're back.
    .onChange(of: isCovered, initial: true) { change.isCovered = isCovered }
    .onDisappear { change.leave() }
  }

  private func listen(_ url: URL) -> some View {
    Button {
      Task { _ = await audio.play(url, rate: 1) }
    } label: {
      Label {
        Text("Listen", tableName: "Family", comment: "[play-sound] A button that plays a sound")
      } icon: {
        Image(systemName: "speaker.wave.2")
      }
    }
    .buttonStyle(.outline)
    .controlSize(.large)
  }

  private func pick(_ index: Int) {
    if question.multiple {
      picked.formSymmetricDifference([index])
    } else {
      picked = [index]
      send(.init(answerIndex: index, questionId: question.id))
    }
  }

  private func send(_ answer: SchoolSchemas.LanguageLevelTestAnswerInput) {
    let (student, language) = (dependencies.student, page.language)
    change.run("answer", answer) {
      await student.checkStart(language, answer, key: $0)
    } then: { next in
      if let next {
        picked = []
        question = next
      } else {
        dismiss()
      }
    }
  }
}
