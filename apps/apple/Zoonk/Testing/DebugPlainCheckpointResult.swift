#if DEBUG
  import SwiftUI

  /// A set of questions with no duel, just finished: its score, the answers beside it where the
  /// screen has two panes or behind "See answers" on a phone.
  struct DebugPlainCheckpointResult: View {
    @State private var showsReview = false

    var body: some View {
      CheckpointResultView(
        load: Self.load, state: Self.state, showsReview: $showsReview, close: {})
    }

    private static let ids = [
      "01a25c6c-0000-7000-8000-00000000000a", "01a25c6c-0000-7000-8000-00000000000b",
      "01a25c6c-0000-7000-8000-00000000000c",
    ]

    private static let load: CheckpointLoad = {
      let texts = [
        ("Which force keeps the electron near the nucleus?", ["Gravity", "Electric attraction"]),
        ("What does a photon carry?", ["Energy", "Charge"]),
        ("What is a quantum?", ["The smallest amount of something", "A kind of atom"]),
      ]
      let questions = zip(ids, texts).map { id, text in
        PracticeQuestion(itemId: id, format: .multipleChoice, question: text.0, options: text.1)
      }
      let json = #"""
        {"blockId":"b","checklist":[],"kind":"weekly","mock":false,
         "nextPhase":null,"passMark":2,"phase":null,"planItemId":null,"questions":[],
         "reinforcementLessons":0,"rematch":false,"result":null,"retry":null,
         "reward":{"badge":false,"brainPower":50,"glasses":null,"phaseComplete":false},
         "sessionId":"s","status":"active","timeLimitMinutes":null,"title":null,
         "trueFalseLabels":"trueFalse"}
        """#
      let checkpoint = try! JSONDecoder().decode(
        Components.Schemas.Checkpoint.self, from: Data(json.utf8))
      return CheckpointLoad(
        checkpoint: checkpoint, questions: questions, trueFalseLabels: .trueFalse)
    }()

    private static let state: CheckpointDuelState = {
      var state = CheckpointDuelState(load: load)
      let picks = [(1, true), (0, true), (1, false)]
      for (id, pick) in zip(ids, picks) {
        state.answered(
          .choice(pick.0), isCorrect: pick.1, itemId: id, reinforcementLessons: nil,
          transcript: nil, setId: nil)
        state.next()
      }
      let answers = zip(ids, [1, 0, 0]).enumerated().map { index, pair in
        #"""
        {"itemId":"\#(pair.0)","isCorrect":\#(index < 2),"correctAnswer":{"selectedIndex":\#(pair.1)},
         "givenAnswer":{"selectedIndex":\#(picks[index].0)}, "explanation":"Only this one fits what the lesson showed.","workedSteps":[]}
        """#
      }
      let json = #"""
        {"blockId":"b","brainPower":50,"capsulesOpened":0,"ceremony":null,"certificates":[],
         "checkpoint":{"answers":[\#(answers.joined(separator: ","))],"correct":2,"kind":"weekly",
           "passMark":2,"passed":true,"total":3},
         "blocks":[],"dayProgress":{"catchUp":null,"lead":"done","lessonsComing":false,"percent":33},
         "sessionId":"s1","localDate":"2026-12-09","goalId":null,"finishedChapterId":null,
         "alternativePosition":null,"held":null,"deferredLessonsCount":0,
         "minutes":{"dailyGoal":30,"done":10,"left":20,"planned":30},"next":null,
         "completedMissions":[],"correct":2,"fullMeal":{"bonus":0,"paid":false},"milestones":[],
         "missions":[],"netScore":null,"nextBlockId":null,"reached":{"energy":null,"level":null},
         "sessionBar":{"completed":1,"total":3},"reminderOffer":null,"sessionCompleted":false,
         "topHyperdrive":1,"total":3}
        """#
      state.finished(
        try! JSONDecoder().decode(
          Components.Schemas.StudyBlockCompletion.self, from: Data(json.utf8)))
      return state
    }()
  }
#endif
