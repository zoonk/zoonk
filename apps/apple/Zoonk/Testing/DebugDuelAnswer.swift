#if DEBUG
  import SwiftUI

  /// A Trickster fight's question just after its check, as the checkpoint screen draws it: the
  /// shield header, the checked question and the answer's band, a hit (`hit`) or a block.
  struct DebugDuelAnswer: View {
    @State private var state: CheckpointDuelState
    @State private var draft: PracticeAnswer?

    init(hit: Bool) {
      var state = CheckpointDuelState(load: Self.load)
      state.answered(
        .choice(hit ? 1 : 0), isCorrect: hit, itemId: "c", reinforcementLessons: nil,
        transcript: nil, setId: nil)
      _state = State(initialValue: state)
      _draft = State(initialValue: .choice(hit ? 1 : 0))
    }

    var body: some View {
      if let question = state.currentQuestion, let feedback = state.feedback {
        let asked = PracticeQuestionView(
          question: question, labels: .trueFalse,
          result: PracticeItemResult(
            answer: feedback.answer, correctAnswer: nil, isCorrect: feedback.isCorrect),
          isLocked: true, draft: $draft)

        PracticeTaskLayout(
          index: state.verdicts.count,
          band: BarBand(tone: feedback.isCorrect ? .right : .wrong, arrives: true) {
            DuelBand(state: state, isCorrect: feedback.isCorrect)
          }
        ) {
          asked.stimulus
        } response: {
          asked.response
        } actions: {
          PracticeMainButton(
            title: LocalizedStringResource(
              "Continue", table: "Practice", comment: "Moves on after a grade.")
          ) {}
        }
        .taskProgressBar(TricksterShieldBar(state: state))
      }
    }

    private static let load: CheckpointLoad = {
      let texts = [
        (
          "a", "Which force keeps the electron near the nucleus?",
          ["Gravity", "Electric attraction"]
        ),
        ("b", "What does a photon carry?", ["Energy", "Charge"]),
        (
          "c", "Why doesn't the electron spiral into the nucleus?",
          [
            "It runs out of energy", "Its energy comes in fixed levels",
          ]
        ),
        ("d", "What is a quantum?", ["The smallest amount of something", "A kind of atom"]),
        ("e", "What does the uncertainty principle limit?", ["Speed", "What we can know at once"]),
      ]
      let answered = ["a": true, "b": false]
      let questions = texts.map { id, text, options in
        var question = PracticeQuestion(
          itemId: id, format: .multipleChoice, question: text, options: options)
        question.answered = answered[id].map { PracticeAnsweredMark(blank: false, isCorrect: $0) }
        return question
      }
      let json = #"""
        {"blockId":"b","checklist":[],"kind":"weekly","weeklyActivity":"trickster","mock":false,
         "nextPhase":null,"passMark":3,"phase":null,"planItemId":null,"questions":[],
         "reinforcementLessons":0,"rematch":false,"result":null,"retry":null,
         "reward":{"badge":true,"brainPower":500,"glasses":null,"phaseComplete":true},
         "sessionId":"s","status":"active","timeLimitMinutes":null,"title":null,
         "trueFalseLabels":"trueFalse"}
        """#
      let checkpoint = try! JSONDecoder().decode(
        Components.Schemas.Checkpoint.self, from: Data(json.utf8))
      return CheckpointLoad(
        checkpoint: checkpoint, questions: questions, trueFalseLabels: .trueFalse)
    }()
  }
#endif
