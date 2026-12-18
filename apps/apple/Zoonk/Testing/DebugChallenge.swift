#if DEBUG
  import SwiftUI

  struct DebugChallenge: View {
    private let step: LessonStep
    @State private var state: LessonPlayerState
    private let team = ["Marta"]

    init() {
      let step = try! JSONDecoder().decode(LessonStep.self, from: Data(Self.fixture.utf8))
      self.step = step
      var state = LessonPlayerState(lessonId: "debug", steps: [step])
      if let place = debugLaunchValue("ZOONK_DEBUG_CHALLENGE_PLACE") {
        state.resume(
          from: [], place: try! JSONDecoder().decode(LessonPlace.self, from: Data(place.utf8)))
      }
      _state = State(initialValue: state)
    }

    var body: some View {
      if state.phase != .completed, case .challenge(let content) = step.content,
        let primary = LessonActionBar.PrimaryAction.challenge(state)
      {
        let shown = ShownVerdict(state, team: team)
        ScrollView {
          VStack(alignment: .leading, spacing: 20) {
            ForEach([LessonStepPart.screen, .turn], id: \.self) { part in
              ChallengeStepView(
                step: step, content: content, state: state,
                select: { state.select($0, for: step.id) }, team: team, part: part)
            }
          }
          .taskColumn(alignment: .leading)
        }
        .id(state.challengeScreen)
        .bottomBar(
          band: shown.map { verdict in
            BarBand(tone: verdict.verdict.tone, arrives: !state.reviewing) {
              LessonBarVerdict(shown: verdict, language: "en")
            }
          }
        ) {
          StepBackButton(label: Text(verbatim: "Previous screen")) { state.goBack() }
            .disabled(!state.canGoBack)
          Button {
            if primary.action == .check {
              state.resolve(
                step.id,
                result: LessonStepResult(
                  isCorrect: state.segments.contains(.right), answerText: nil, correctAnswer: nil,
                  feedback: nil))
            } else {
              state.continueLesson()
            }
          } label: {
            TaskActionLabel(title: primary.title)
          }
          .disabled(primary.isDisabled)
          .buttonStyle(.mainAction)
          .barMainAction()
        }
        .answerSounds(
          verdict: shown?.result.map { SoundCue.verdict(isCorrect: $0.isCorrect) },
          live: !state.reviewing, soundsEnabled: true
        )
        .taskSegmentsBar(
          TaskSegments(segments: state.segments, label: Text(verbatim: "Lesson progress"))
        )
        .taskTitle(Text(verbatim: "What if? Monthly expenses"))
        .environment(\.isTaskScreen, true)
      } else {
        Text(verbatim: "Lesson complete")
      }
    }

    private static let nextMonth = #"""
      {"label": "Next month", "panel": {"metrics": [
        {"label": "Pay", "value": "$2,000"},
        {"label": "Expenses", "value": "$1,600"},
        {"label": "Left over", "value": "$400"},
        {"label": "Upcoming rent increase", "value": "$100"}]}}
      """#

    private static let higherRent = #"""
      {"label": "After the rent increase", "panel": {"metrics": [
        {"label": "Pay", "value": "$2,000"},
        {"label": "Expenses", "value": "$1,700"}]}}
      """#

    private static let fixture = #"""
      {"id": "challenge", "position": 0, "skillId": null, "citation": null, "image": null,
       "imagePending": false, "kind": "challenge", "content": {
        "title": "Will you have $700 left again?", "setting": "Monthly expenses",
        "mission": "Predict what changes when a one-time payment stops.",
        "team": [{"id": "friend", "role": "Roommate", "expertise": "Shared bills", "ai": false}],
        "panels": [{"title": "This month", "metrics": [
          {"label": "Pay", "value": "$2,000"},
          {"label": "Bike sale", "value": "$300"},
          {"label": "Expenses", "value": "$1,600"},
          {"label": "Left over", "value": "$700"}]}],
        "startNodeId": "sale",
        "nodes": [
         {"id": "sale", "prompt": "How much will you have left next month?",
          "messages": [{"from": "friend", "text": "The bike is sold. Our pay and bills stay the same."}],
          "choices": [
           {"id": "same", "text": "$700", "next": "rent", "quality": "weak", "replies": [],
            "timeJump": \#(nextMonth), "note": {"text": "The $300 bike sale only happened once. Only your pay comes in again."}},
           {"id": "less", "text": "$400", "next": "rent", "quality": "strong", "replies": [],
            "timeJump": \#(nextMonth), "note": {"text": "Your pay covers the same bills, but the $300 from the bike sale was a one-time payment."}},
           {"id": "sale", "text": "$300", "next": "rent", "quality": "weak", "replies": [],
            "timeJump": \#(nextMonth), "note": {"text": "The $300 was the bike sale. Subtract $1,600 in bills from your $2,000 pay."}}]},
         {"id": "rent", "prompt": "What changes in your budget?",
          "messages": [{"from": "friend", "text": "Our rent goes up the month after that."}],
          "choices": [
           {"id": "once", "text": "We’ll have $100 less that month.", "next": "end",
            "quality": "fair", "replies": [], "timeJump": \#(higherRent),
            "note": {"text": "The first month is right. The rent increase also applies to every month after that.", "example": "We’ll have $300 left each month."}},
           {"id": "always", "text": "We’ll have $300 left each month.", "next": "end",
            "quality": "strong", "replies": [], "timeJump": \#(higherRent), "note": {"text": "Rent is a recurring expense. Each month, $400 minus $100 leaves $300."}},
           {"id": "more", "text": "We’ll have $500 left each month.", "next": "end",
            "quality": "weak", "replies": [], "timeJump": \#(higherRent), "note": {"text": "Higher rent takes money out of the budget.", "example": "We’ll have $300 left each month."}}]}],
        "endings": [{"id": "end", "outcome": "The bike sale helped once. Higher rent leaves you with $300 every month."}]}}
      """#
  }
#endif
