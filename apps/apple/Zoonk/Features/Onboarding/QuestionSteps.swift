import SwiftUI

let onboardingAnswerLimit = 200

/// A question opens on the learner's latest answer this visit, else the one saved on the goal.
struct QuestionStep: View {
  var given: OnboardingAnswer?
  let step: Components.Schemas.PathOnboardingStep
  let view: GoalOnboarding
  let subject: String
  /// The goal can't be planned without it: no Skip, and the buddy says why.
  var isRequired = false
  let onAnswer: ([String: Any]) -> Void

  @Environment(LearnerSummaryStore.self) private var learner

  var body: some View {
    question
      .environment(\.isRequiredStep, isRequired)
  }

  @ViewBuilder
  private var question: some View {
    let saved = SavedAnswers(view.goal.details)

    switch step {
    case .unrecognized: EmptyView()
    case .purpose:
      PurposeQuestion(subject: subject, onAnswer: onAnswer, picked: givenPurpose ?? saved.purpose)
    case .role:
      let role = givenRole ?? saved.role

      RoleQuestion(
        subject: subject, isCareerChange: saved.isCareerChange, onAnswer: onAnswer,
        role: role.role, second: role.second)
    case .reason:
      let reason = givenReason ?? saved.reason

      ReasonQuestion(
        subject: subject, reasons: view.languageAimView?.reasons ?? [],
        certificateExample: certificateExample(
          language: view.goal.targetLanguage, region: view.goal.targetRegion),
        onAnswer: onAnswer, picked: reason.reason, words: reason.words)
    case .target:
      TextQuestion(
        kind: TextQuestion.Kind(examTarget: saved.examTarget), subject: subject,
        onAnswer: onAnswer, text: givenTarget ?? saved.target)
    case .targetDate:
      let problem = DateProblem(view.dateProblem)

      DateQuestion(
        subject: subject, booked: view.bookedExam, examDays: view.examDays,
        initialDate: view.datePick(given: given),
        problem: problem,
        today: GoalDate.today(now: .now, timeZone: view.goal.timezone), onAnswer: onAnswer)
    case .followUps:
      FollowUpsQuestion(
        draft: FollowUpDraft(goalID: view.goal.id), subject: subject, questions: view.followUps,
        initialAnswers: givenFollowUps ?? saved.followUps(view.followUps), onAnswer: onAnswer)
    case .examChoice:
      // The picks start over from the choices the server sends, which research can change.
      ExamChoiceQuestion(subject: subject, choices: view.examChoices, onAnswer: onAnswer)
        .id(view.examChoices)
    case .level:
      if view.examSubjects.count > 1 {
        SubjectsLevelQuestion(
          subject: subject, subjects: view.examSubjects, onAnswer: onAnswer,
          known: Set(givenLevel.map { $0.knownSubjects ?? [] } ?? saved.knownSubjects))
      } else {
        LevelQuestion(
          subject: subject, testMinutes: view.quickTestMinutes, onAnswer: onAnswer,
          picked: givenLevel.map(LevelChoices.choice) ?? saved.levelChoice)
      }
    case .buddy:
      BuddyQuestion(
        onAnswer: onAnswer, kind: givenBuddy?.kind ?? learner.summary.value?.buddy.kind ?? .zu,
        name: givenBuddy?.name ?? learner.summary.value?.buddyName ?? "")
    case .contentCountry:
      CountryQuestion(
        view: view, subject: subject, onAnswer: onAnswer, picked: view.countryPick(given: given))
    case .addressForm, .work, .tools, .studies, .watch, .listen, .play, .read, .activities,
      .conditions, .learningSupport:
      EmptyView()
    // The path has no time question; the spec lists it until the old flow is gone.
    case .placement, .plan:
      EmptyView()
    }
  }

  private var givenPurpose: String? {
    guard case .PathOnboardingAnswerInputPurpose(let answer) = given else { return nil }
    return answer.purpose.rawValue
  }

  private var givenRole: (role: String, second: String)? {
    guard case .PathOnboardingAnswerInputRole(let answer) = given else { return nil }
    return (answer.role ?? "", answer.targetPosition ?? answer.tasks ?? "")
  }

  private var givenReason: (reason: String?, words: String)? {
    guard case .PathOnboardingAnswerInputReason(let answer) = given else { return nil }
    return (answer.reason?.rawValue, answer.words ?? "")
  }

  private var givenTarget: String? {
    guard case .PathOnboardingAnswerInputTarget(let answer) = given else { return nil }
    return answer.target ?? ""
  }

  private var givenFollowUps: [String]? {
    guard case .PathOnboardingAnswerInputFollowUps(let answer) = given else { return nil }
    return view.followUps.indices.map {
      answer.answers.indices.contains($0) ? answer.answers[$0] ?? "" : ""
    }
  }

  private var givenLevel: Components.Schemas.PathOnboardingAnswerInputLevel? {
    guard case .PathOnboardingAnswerInputLevel(let answer) = given else { return nil }
    return answer
  }

  private var givenBuddy: (kind: BuddyKind?, name: String?)? {
    guard case .PathOnboardingAnswerInputBuddy(let answer) = given, let buddy = answer.buddy
    else { return nil }
    return (BuddyKind(rawValue: buddy.value1.kind.rawValue), buddy.value1.name)
  }
}

extension GoalOnboarding {
  /// A date given this visit, none included, so a learner who chose no date reopens without one.
  func datePick(given: OnboardingAnswer?) -> String? {
    guard case .PathOnboardingAnswerInputTargetDate(let answer) = given else {
      return GoalDate.kept(goal.examDate, problem: DateProblem(dateProblem))
    }
    return answer.targetDate
  }

  func countryPick(given: OnboardingAnswer?) -> CountryChoice? {
    guard case .PathOnboardingAnswerInputContentCountry(let pick) = given else {
      return contentCountry.picked.map { CountryChoice(code: $0.code, name: $0.name) }
    }
    guard let code = pick.country else { return nil }
    let name = Locale(identifier: goal.language).localizedString(forRegionCode: code)
    return CountryChoice(code: code, name: name ?? code)
  }
}

/// Main's `onboarding-view-reads.ts`: the answers saved on the goal (`goal.details`), which a
/// question opens on when this visit has none, such as after reopening the app.
struct SavedAnswers: Decodable {
  private struct FollowUp: Decodable {
    let question: String?
    let answer: String?
  }

  private enum Key: String, CodingKey {
    case answered, examTarget, followUps, knownSubjects, level, purpose, reason, reasonChoice, role
    case targetNote, targetPosition, targetScore, tasks
  }

  private var text: [Key: String] = [:]
  private var answered: [String] = []
  private var savedFollowUps: [FollowUp] = []
  private(set) var knownSubjects: [String] = []

  init(_ details: some Encodable) {
    self = (try? PracticeJSON.recode(details, as: Self.self)) ?? Self()
  }

  private init() {}

  init(from decoder: Decoder) throws {
    let container = try decoder.container(keyedBy: Key.self)

    for key in container.allKeys {
      if let value = try? container.decode(String.self, forKey: key) {
        text[key] = value
      }
    }

    answered = (try? container.decode([String].self, forKey: .answered)) ?? []
    knownSubjects = (try? container.decode([String].self, forKey: .knownSubjects)) ?? []
    savedFollowUps = (try? container.decode([FollowUp].self, forKey: .followUps)) ?? []
  }

  var purpose: String? {
    text[.purpose].flatMap(Components.Schemas.PathOnboardingAnswerInputPurpose.PurposePayload.init)?
      .rawValue
  }

  var isCareerChange: Bool { text[.purpose] == "careerChange" }

  /// `second` is the role a career change aims for, or what the learner uses it for at work.
  var role: (role: String, second: String) {
    (text[.role] ?? "", text[isCareerChange ? .targetPosition : .tasks] ?? "")
  }

  /// The reason picked (`reasonChoice`), and the words typed with it, which core saves as `reason`
  /// in its place.
  var reason: (reason: String?, words: String) {
    guard
      let choice = text[.reasonChoice],
      Components.Schemas.PathOnboardingAnswerInputReason.ReasonPayload(rawValue: choice) != nil
    else { return (nil, "") }

    let saved = text[.reason] ?? ""
    return (choice, saved == choice ? "" : saved)
  }

  var examTarget: String? { text[.examTarget] }

  var target: String {
    switch TextQuestion.Kind(examTarget: examTarget) {
    case .admission: text[.targetNote] ?? ""
    case .position: text[.targetPosition] ?? ""
    case .score: text[.targetScore] ?? ""
    }
  }

  func followUps(_ questions: [String]) -> [String] {
    questions.map { question in
      savedFollowUps.first { $0.question == question }?.answer ?? ""
    }
  }

  /// A level the learner picked, else the short test once the level was answered without one.
  var levelChoice: String? {
    if let level = text[.level].flatMap(OwnLevel.init(rawValue:)) {
      return level.rawValue
    }

    return answered.contains("level") ? LevelChoices.quickTest : nil
  }
}

/// A question's list, with its buttons in the bottom bar so they stay in reach however long the
/// list is. While an answer saves (`sendsAnswer`), its fields lock (`locksWhileSaving`) and only the
/// button that sent it spins; the list itself stays enabled, so that button keeps its focus. A failed
/// save says so over the bar.
struct QuestionForm<Content: View, Buttons: View>: View {
  @ViewBuilder let content: Content
  @ViewBuilder let buttons: Buttons

  @Environment(\.answerNote) private var note

  init(@ViewBuilder content: () -> Content, @ViewBuilder buttons: () -> Buttons) {
    self.content = content()
    self.buttons = buttons()
  }

  var body: some View {
    ZoonkList {
      content
    }
    .scrollDismissesKeyboard(.interactively)
    .bottomBar(note: note) {
      buttons
    }
  }
}

extension QuestionForm where Buttons == EmptyView {
  init(@ViewBuilder content: () -> Content) {
    self.init(content: content) {}
  }
}

extension EnvironmentValues {
  @Entry var isSavingAnswer = false
  /// A setup step the goal can't be planned without: its bar has no Skip.
  @Entry var isRequiredStep = false
  /// Setup's steps name the goal in their dashes and overview, so their titles carry no chip.
  @Entry var stepHeaderShowsSubject = true
  @Entry fileprivate var answerNote: BarNote?
  @Entry var setupBarTouches: SetupBarTouches?
}

extension View {
  /// The answer this question screen sends.
  func sendsAnswer(isSaving: Bool, failed: Bool) -> some View {
    sendsAnswer(isSaving: isSaving, note: failed ? .didntSave : nil)
  }

  /// Setup's answers: `note` says a save didn't reach the server, or why this screen's was refused.
  func sendsAnswer(isSaving: Bool, note: SetupNote?) -> some View {
    environment(\.isSavingAnswer, isSaving)
      .environment(\.answerNote, note?.barNote)
  }
}

/// Setup's bar asks it whether a press is the second touch of a tap that just moved the screen on,
/// and tells it of a press that went through.
struct SetupBarTouches {
  let ignoresPress: (ContinuousClock.Instant) -> Bool
  let pressed: () -> Void
}

extension View {
  /// The answer being saved can't change.
  func locksWhileSaving() -> some View {
    modifier(LocksWhileSaving())
  }
}

private struct LocksWhileSaving: ViewModifier {
  @Environment(\.isSavingAnswer) private var isSaving

  func body(content: Content) -> some View {
    content.disabled(isSaving)
  }
}

/// Which of a step's buttons sent the answer that's saving: only it spins, and the other waits.
struct StepSender {
  enum Button {
    case proceed
    case skip
  }

  private var pressed: Button?

  mutating func press(_ button: Button) {
    pressed = button
  }

  /// Forgets the sender once its save ends, so a save started elsewhere, such as by a picked row,
  /// spins neither button.
  mutating func saveEnded() {
    pressed = nil
  }

  func sent(_ button: Button, isSaving: Bool) -> Bool {
    isSaving && pressed == button
  }
}

struct StepHeader: View {
  var subject: String?
  var position: Text?
  let title: Text
  var description: Text?
  /// What belongs to the title, drawn under it in the heading, such as a result's course line.
  var below: AnyView?
  /// The plan's reveal ends setup: no step after it has a title to line up with.
  var linesUpWithSteps = true
  /// The buddy over the title, where the step is a moment of its own, such as a stopped wait.
  var buddy: BuddyExpression?
  /// The buddy's one sentence under the title, its face beside it: why a required answer is
  /// needed, or what an optional one changes.
  var says: Text?

  @Environment(\.onboardingAside) private var aside
  @Environment(\.stepHeaderShowsSubject) private var showsSubject

  /// Setup's steps put their titles at one height, chip or not; the same screens elsewhere, such
  /// as About you in Settings, are pages, with nothing over their titles.
  private var keepsChipRoom: Bool {
    guard linesUpWithSteps, showsSubject else { return false }
    if case .planSoFar = aside { return true } else { return false }
  }

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 0) {
        if let buddy {
          TitleBuddy(expression: buddy)
        }

        PageHeader(
          title,
          chip: showsSubject ? subject.map { Chip(Text(verbatim: $0)) } : nil,
          position: position,
          keepsChipRoom: keepsChipRoom,
          supporting: description
        )

        if let says {
          BuddySays(words: says)
        }

        below
      }
    }
    // Main's step reads on from its heading, a row's room below it, not a section's.
    .sectionSpacing(0)
  }
}

/// A step's Skip and Continue, for a screen's bottom bar: `.bottomBar { StepButtons(...) }`, or a
/// `QuestionForm`'s `buttons`. Plain Skip is text only. The pressed button spins while saving.
struct StepButtons: View {
  var canContinue = true
  var canSkip = true
  var continueLabel: Text?
  var skipLabel: Text?
  var skipIcon: ActionIcon?
  let onContinue: () -> Void
  var onSkip: (() -> Void)?

  @Environment(\.isSavingAnswer) private var isSaving
  @Environment(\.setupBarTouches) private var touches
  @Environment(\.isRequiredStep) private var isRequired
  @State private var sender = StepSender()

  @ViewBuilder var body: some View {
    let proceeds = sender.sent(.proceed, isSaving: isSaving)
    let skips = sender.sent(.skip, isSaving: isSaving)

    if let onSkip, !isRequired {
      BusyButton(isBusy: skips, icon: skipIcon) {
        press(.skip, onSkip)
      } label: {
        skipLabel
          ?? Text(
            "Skip", tableName: "Onboarding", comment: "Skips an optional onboarding question")
      }
      .quietAction()
      .disabled((!canSkip || isSaving) && !skips)
    }

    BusyButton(isBusy: proceeds) {
      press(.proceed, onContinue)
    } label: {
      continueLabel
        ?? Text("Continue", tableName: "Onboarding", comment: "Saves an onboarding answer")
    }
    .buttonStyle(.mainAction)
    .disabled((!canContinue || isSaving) && !proceeds)
    .keyboardShortcut(.defaultAction)
    .onChange(of: isSaving) {
      if !isSaving {
        sender.saveEnded()
      }
    }
  }

  /// A touch right after a touch moved setup on to this screen is the same tap landing twice.
  private func press(_ button: StepSender.Button, _ action: () -> Void) {
    guard touches?.ignoresPress(.now) != true else {
      return
    }
    touches?.pressed()

    sender.press(button)
    action()
  }
}

struct ChoiceRows<Value: Hashable>: View {
  struct Choice {
    let value: Value
    let label: String
    var detail: Text?
  }

  let choices: [Choice]
  var picked: Value?
  var header: Text?
  let onPick: (Value) -> Void

  var body: some View {
    Section {
      ForEach(choices, id: \.value) { choice in
        ChoiceRow(
          Text(verbatim: choice.label), detail: choice.detail, isPicked: picked == choice.value
        ) {
          onPick(choice.value)
        }
      }
    } header: {
      if let header {
        SectionTitle(header)
      }
    }
  }
}

/// Main's `CountryStep`: a pick waits for Continue, since a mis-tap would start a course about the
/// wrong country. Skip keeps the language's own country; an exam's plans from the exam's name alone.
private struct CountryQuestion: View {
  let view: GoalOnboarding
  let subject: String
  let onAnswer: ([String: Any]) -> Void

  @State var picked: CountryChoice?
  @State private var isPickingAnother = false
  @State private var pickedInSheet = false
  /// A country picked in the sheet becomes the list's selected row; VoiceOver lands on it once the
  /// sheet is gone, instead of on "Another country", so it says which one it is.
  @AccessibilityFocusState private var focusedCountry: String?

  var body: some View {
    QuestionForm {
      // Another country's exam of the same name is another exam, so the question is whose it is.
      StepHeader(
        subject: subject,
        title: isExam
          ? Text("Which country’s exam is it?", tableName: "Onboarding")
          : Text(
            "Which country should your lessons be about?", tableName: "Onboarding",
            comment: "Onboarding question for a goal whose content changes from country to country"),
        says: isExam
          ? Text(
            "The same exam differs from country to country, so I need yours to build your plan.",
            tableName: "Onboarding",
            comment: "The buddy, under the required question of which country's exam it is")
          : Text(
            "I’ll use it for examples, money and units in your lessons.", tableName: "Onboarding",
            comment: "The buddy, under the question of which country the lessons are about"))

      Section {
        ForEach(choices) { choice in
          ChoiceRow(Text(choice.name), isPicked: picked?.code == choice.code) {
            picked = choice
          }
          .accessibilityFocused($focusedCountry, equals: choice.code)
        }

        Button {
          isPickingAnother = true
        } label: {
          let another = Text(
            "Another country", tableName: "Onboarding",
            comment: "Opens every country, after the ones the content country question suggests"
          )

          another
            .layoutPart(.label, text: another)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
            .frame(maxWidth: .infinity, alignment: .leading)
            .disclosureChevron()
            .contentShape(.rect)
        }
        // On the row itself: a modifier on the Section reaches each of its rows, one sheet each.
        .sheet(isPresented: $isPickingAnother) {
          if pickedInSheet {
            pickedInSheet = false
            focusedCountry = picked?.code
          }
        } content: {
          CountryPickerSheet(
            title: Text(
              "Country", tableName: "Plan",
              comment:
                "Title of the sheet that picks a language goal's country, such as Argentina; the row that opens it says Language"
            ),
            language: view.goal.language,
            suggested: suggested,
            selected: picked?.code
          ) { choice in
            picked = choice
            pickedInSheet = true
            return true
          }
          .zoonkSheet()
        }
      }
      .locksWhileSaving()
    } buttons: {
      StepButtons(canContinue: picked != nil) {
        if let picked {
          onAnswer(["country": picked.code, "question": "contentCountry"])
        }
      } onSkip: {
        onAnswer(["question": "contentCountry"])
      }
    }
  }

  private var isExam: Bool {
    view.goal.kind == .exam
  }

  private var suggested: [CountryChoice] {
    .init(suggested: view.contentCountry.suggested)
  }

  private var defaultCountry: CountryChoice? {
    CountryChoice(view.contentCountry.defaultCountry)
  }

  /// Core's suggestions, or the language's own country without any; a country picked from the rest
  /// comes first, picked.
  private var choices: [CountryChoice] {
    let listed = suggested.isEmpty ? (defaultCountry.map { [$0] } ?? []) : suggested

    guard let picked, !listed.contains(where: { $0.code == picked.code }) else {
      return listed
    }

    return [picked] + listed
  }
}

private struct PurposeQuestion: View {
  let subject: String
  let onAnswer: ([String: Any]) -> Void

  @State var picked: String?

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: Text(
          "What do you want from it?", tableName: "Onboarding",
          comment: "Onboarding question: what the learner hopes to get from learning it"),
        says: Text(
          "This tells me what your lessons should help you do.", tableName: "Onboarding",
          comment: "The buddy, under the question of what the learner wants from a goal"))

      ChoiceRows(
        choices: [
          .init(
            value: "overview",
            label: String(
              localized: "Get an overview", table: "Onboarding", comment: "Purpose choice"),
            detail: Text("I want a quick look at the big ideas", tableName: "Onboarding")
          ),
          .init(
            value: "deep",
            label: String(
              localized: "Understand it well", table: "Onboarding", comment: "Purpose choice"),
            detail: Text("I want to go deeper, one level at a time", tableName: "Onboarding")),
          .init(
            value: "work",
            label: String(
              localized: "Use it at work", table: "Onboarding", comment: "Purpose choice")),
          .init(
            value: "careerChange",
            label: String(
              localized: "Change careers", table: "Onboarding", comment: "Purpose choice"),
            detail: Text(
              "I want to learn what I need for a new role and build a portfolio",
              tableName: "Onboarding")),
          .init(
            value: "refresh",
            label: String(
              localized: "Refresh what I studied", table: "Onboarding", comment: "Purpose choice"),
            detail: Text("I want to get back to the level I had", tableName: "Onboarding")),
        ],
        picked: picked
      ) { purpose in
        picked = purpose
      }
      .locksWhileSaving()
    } buttons: {
      // Skip is the "something else": the purpose that picks nothing.
      StepButtons(canContinue: picked != nil) {
        picked.map(answer)
      } onSkip: {
        answer("other")
      }
    }
  }

  private func answer(_ purpose: String) {
    onAnswer(["purpose": purpose, "question": "purpose"])
  }
}

func certificateExample(language: String?, region: String?) -> String? {
  guard let language else { return nil }
  let tag = Locale.Components(identifier: language).languageComponents
  switch tag.languageCode?.identifier {
  case "de": return "Goethe-Zertifikat"
  case "en": return "IELTS"
  case "es": return "DELE"
  case "fr": return "DELF"
  case "it": return "CELI"
  case "ja": return "JLPT"
  case "ko": return "TOPIK"
  case "pt":
    let tagRegion =
      tag.script == nil || tag.script?.identifier == "Latn"
      ? tag.region?.identifier : nil
    switch region ?? tagRegion {
    case "BR": return "Celpe-Bras"
    case "PT": return "CAPLE"
    default: return "ACTFL OPI"
    }
  case "zh": return "HSK"
  default: return nil
  }
}

/// Main's `ReasonStep`: each reason with the level it aims for. One with a level moves on when it's
/// picked; a certificate and Something else ask for words first, in a box under the list, so no row
/// moves.
private struct ReasonQuestion: View {
  let subject: String
  let reasons: [LanguageAimView.Reason]
  let certificateExample: String?
  let onAnswer: ([String: Any]) -> Void

  @State var picked: String?
  @State var words = ""

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: Text(
          "Why are you learning it?", tableName: "Onboarding",
          comment: "Onboarding question for a language goal"),
        says: Text(
          "This tells me which situations to practice with you.", tableName: "Onboarding",
          comment: "The buddy, under the question of why the learner learns a language"))

      Section {
        ForEach(reasons, id: \.reason) { reason in
          ChoiceRow(isPicked: picked == reason.reason) {
            pick(reason.reason)
          } words: {
            row(reason)
          }
        }
      }
      .locksWhileSaving()

      if let picked, Self.asksWords(picked) {
        Section {
          wordsField(picked)
        }
        .locksWhileSaving()
      }

    } buttons: {
      StepButtons(
        canContinue: picked.map { $0 != "certificate" || !trimmed(words).isEmpty } ?? false
      ) {
        picked.map(answer)
      } onSkip: {
        onAnswer(["question": "reason", "reason": NSNull()])
      }
    }
  }

  private static func asksWords(_ reason: String) -> Bool {
    reason == "certificate" || reason == "other"
  }

  private func pick(_ reason: String) {
    picked = reason
  }

  private func answer(_ reason: String) {
    var input: [String: Any] = ["question": "reason", "reason": reason]

    if Self.asksWords(reason) {
      input["words"] = trimmed(words).isEmpty ? NSNull() : trimmed(words)
    }

    onAnswer(input)
  }

  private func row(_ reason: LanguageAimView.Reason) -> some View {
    let copy = Self.copy(reason.reason)

    return ChoiceWords(
      title: Text(verbatim: copy.label),
      detail: reason.reason == "certificate"
        ? certificateExample.map { example in
          Text(
            "For example: \(example)", tableName: "Onboarding",
            comment: "An exam a language learner might want to pass")
        }
        : copy.description.map { Text(verbatim: $0) })
  }

  @ViewBuilder
  private func wordsField(_ reason: String) -> some View {
    if reason == "certificate" {
      LabeledField(
        label: Text(
          "Which exam?", tableName: "Onboarding",
          comment: "Box for the exam a language learner wants to pass"),
        prompt: nil, text: $words, limit: onboardingAnswerLimit)
    } else {
      LabeledField(
        label: Text(
          "In your own words", tableName: "Onboarding",
          comment: "Box for a language learner's own reason"),
        prompt: nil, text: $words, limit: onboardingAnswerLimit)
    }
  }

  /// Main's `useReasonCopy`.
  private static func copy(_ reason: String) -> (label: String, description: String?) {
    let description: String? =
      switch reason {
      case "travel":
        String(
          localized: "Get by on trips: order, ask the way, small talk", table: "Onboarding",
          comment: "Under the Travel reason")
      case "talk":
        String(
          localized: "Everyday conversations, at home or abroad", table: "Onboarding",
          comment: "Under the Talk with people reason")
      case "work":
        String(
          localized: "Meetings, interviews and classes", table: "Onboarding",
          comment: "Under the Work or study in it reason")
      case "fluent":
        String(
          localized: "Talk about almost anything with ease", table: "Onboarding",
          comment: "Under the Speak it fluently reason")
      case "certificate":
        nil
      default:
        String(
          localized: "In your own words", table: "Onboarding",
          comment: "Under the Something else reason")
      }

    return (languageReasonLabel(reason) ?? reason, description)
  }
}

private struct RoleQuestion: View {
  let subject: String
  let isCareerChange: Bool
  let onAnswer: ([String: Any]) -> Void

  @State var role = ""
  @State var second = ""

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: isCareerChange
          ? Text(
            "Change careers", tableName: "Onboarding", comment: "Purpose choice")
          : Text(
            "What do you do at work?", tableName: "Onboarding", comment: "Onboarding question"),
        says: Text(
          "I’ll use examples from your work.", tableName: "Onboarding",
          comment: "The buddy, under the question of the learner's work"))

      Section {
        if isCareerChange {
          LabeledField(
            label: Text(
              "The role you want", tableName: "Onboarding",
              comment: "Box for the role a career change aims for"),
            prompt: Text(
              "E.g., data analyst, nurse", tableName: "Onboarding",
              comment: "Example roles a career change aims for"),
            text: $second, limit: onboardingAnswerLimit)
          LabeledField(
            label: Text(
              "What you do now", tableName: "Onboarding",
              comment: "Box for the learner's work before a career change"),
            prompt: Text(
              "E.g., teacher, student", tableName: "Onboarding", comment: "Example current roles"),
            text: $role, limit: onboardingAnswerLimit)
        } else {
          LabeledField(
            label: Text(
              "Your role", tableName: "Onboarding", comment: "Box for the learner's role at work"),
            prompt: Text(
              "E.g., nurse, teacher", tableName: "Onboarding", comment: "Example roles at work"),
            text: $role, limit: onboardingAnswerLimit)
          LabeledField(
            label: Text(
              "What you’ll use it for", tableName: "Onboarding",
              comment: "Box for what the learner uses the subject for at work"),
            prompt: Text(
              "E.g., reports, A/B tests", tableName: "Onboarding", comment: "Example uses at work"),
            text: $second, limit: onboardingAnswerLimit)
        }
      }
      .locksWhileSaving()

    } buttons: {
      StepButtons(canContinue: !trimmed(isCareerChange ? second : role).isEmpty) {
        var input: [String: Any] = ["question": "role", "role": value(role)]
        input[isCareerChange ? "targetPosition" : "tasks"] = value(second)
        onAnswer(input)
      } onSkip: {
        onAnswer(["question": "role", "role": NSNull()])
      }
    }
  }
}

struct LabeledField: View {
  let label: Text
  let prompt: Text?
  @Binding var text: String
  var limit: Int?
  var multiline = true
  var hideLabel = false
  /// The screen's, where it moves focus into the field itself.
  var focus: FocusState<Bool>.Binding?

  @FocusState private var ownFocus: Bool

  var body: some View {
    let focus = focus ?? $ownFocus

    FormField(title: hideLabel ? nil : label, isFocused: focus.wrappedValue) {
      // Without a prompt, the field would repeat its label, already shown above, as its placeholder.
      let placeholder = prompt ?? Text(verbatim: "")

      if let limit, !multiline {
        FittedTextInput(text: $text, limit: limit) { text, selection in
          LabeledTextField(text: text, selection: selection, prompt: placeholder) { label }
            .submitLabel(.done)
            .focused(focus)
        }
      } else {
        MultilineTextField(text: $text, limit: limit, prompt: placeholder, label: label)
          .focused(focus)
      }
    }
  }
}

private func trimmed(_ value: String) -> String {
  value.trimmingCharacters(in: .whitespacesAndNewlines)
}

/// A box's answer as the API takes it: its words, or null when left empty.
private func value(_ text: String) -> Any {
  trimmed(text).isEmpty ? NSNull() : trimmed(text)
}

private struct TextQuestion: View {
  enum Kind {
    case admission, position, score

    init(examTarget: String?) {
      self =
        switch examTarget {
        case "position": .position
        case "score": .score
        default: .admission
        }
    }
  }

  let kind: Kind
  let subject: String
  let onAnswer: ([String: Any]) -> Void

  @State var text = ""

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject, title: title,
        says: Text(
          "This tells me what your plan should aim for.", tableName: "Onboarding",
          comment: "The buddy, under the question of the learner's target, such as a score"))

      Section {
        LabeledField(label: label, prompt: prompt, text: $text, limit: onboardingAnswerLimit)
      }
      .locksWhileSaving()

    } buttons: {
      StepButtons(canContinue: !trimmed(text).isEmpty) {
        onAnswer(answer(trimmed(text)))
      } onSkip: {
        onAnswer(answer(nil))
      }
    }
  }

  private func answer(_ value: String?) -> [String: Any] {
    ["question": "target", "target": value ?? NSNull()]
  }

  private var title: Text {
    switch kind {
    case .admission:
      Text(
        "Which course and score are you aiming for?", tableName: "Onboarding",
        comment: "Onboarding question for an admission exam")
    case .position:
      Text(
        "Which position are you applying for?", tableName: "Onboarding",
        comment: "Onboarding question for a civil service exam")
    case .score:
      Text(
        "What score do you need?", tableName: "Onboarding",
        comment: "Onboarding question for an exam goal")
    }
  }

  private var label: Text {
    switch kind {
    case .admission, .score:
      Text(
        "Your target", tableName: "Onboarding",
        comment: "Box for the course and score the learner aims for on the exam")
    case .position:
      Text("Position", tableName: "Onboarding", comment: "Box for the position an exam is for")
    }
  }

  /// No example fits every exam's positions, so the position box has none.
  private var prompt: Text? {
    switch kind {
    case .admission:
      Text(
        "E.g., medicine, 750 points", tableName: "Onboarding", comment: "Example admission targets")
    case .position:
      nil
    case .score:
      Text("E.g., band 7, 100 points", tableName: "Onboarding", comment: "Example score targets")
    }
  }
}

/// Main's `DateStep`: asked only for an exam. Its calendar's day to confirm, or the learner's own;
/// not knowing it yet is the other answer, and Continue without one goes on as that does.
private struct DateQuestion: View {
  @Environment(\.isRequiredStep) private var isRequired

  let subject: String
  /// An exam the learner books their own day for: not having booked it yet is the other answer.
  let booked: Bool
  let examDays: Components.Schemas.PathOnboarding.ExamDaysPayload?
  let initialDate: String?
  let problem: DateProblem?
  /// The goal's today, `YYYY-MM-DD`.
  let today: String
  let onAnswer: ([String: Any]) -> Void

  @State private var picksOtherDate = false
  @State private var date: Date?
  @State private var pickedSitting: String?

  init(
    subject: String,
    booked: Bool,
    examDays: Components.Schemas.PathOnboarding.ExamDaysPayload?,
    initialDate: String?,
    problem: DateProblem?,
    today: String,
    onAnswer: @escaping ([String: Any]) -> Void
  ) {
    self.subject = subject
    self.booked = booked
    self.examDays = examDays
    self.initialDate = initialDate
    self.problem = problem
    self.today = today
    self.onAnswer = onAnswer
    let firstDay = examDays?.days.first
    let choices = examDays?.choices ?? []
    let initialChoice = initialDate.flatMap { choices.contains($0) ? $0 : nil }

    _picksOtherDate = State(
      initialValue: examDays == nil
        || (initialDate != nil && initialDate != firstDay && initialChoice == nil))
    _date = State(initialValue: initialDate.flatMap(UnderstoodRows.day))
    _pickedSitting = State(initialValue: initialChoice ?? choices.first)
  }

  var body: some View {
    if let examDays, examDays.choices.count > 1, !picksOtherDate {
      sittingChoice(examDays.choices, estimated: examDays.estimated)
    } else if let examDays, let first = examDays.days.first,
      let firstDay = UnderstoodRows.day(first), !picksOtherDate
    {
      examDate(examDays, first: first, firstDay: firstDay)
    } else {
      QuestionForm {
        StepHeader(
          subject: subject, title: Text("When is your exam?", tableName: "Onboarding"),
          says: isRequired
            ? Text(
              "Your exam date has passed, so I need a new one to plan your time.",
              tableName: "Onboarding",
              comment: "The buddy, under the exam date question when the date saved has passed")
            : Text(
              "This tells me how to pace your plan.", tableName: "Onboarding",
              comment: "The buddy, under the question of when the learner's exam is"))

        Section {
          if let date {
            DatePicker(
              selection: Binding {
                date
              } set: {
                self.date = $0
              }, in: GoalDate.range(today: today),
              displayedComponents: .date
            ) {
              Text("Date", tableName: "Onboarding", comment: "Label of the goal's date picker")
            }

            noSittingRows(for: date)

            Button {
              self.date = nil
            } label: {
              Text("Remove date", tableName: "Onboarding", comment: "Clears the goal's date")
                .softLink()
            }
          } else {
            Button {
              date = Calendar.isoLocal.date(byAdding: .month, value: 3, to: .now)
            } label: {
              LabeledContent {
                Text(
                  "Choose a date", tableName: "Onboarding", comment: "Shows the goal's date picker")
              } label: {
                Text("Date", tableName: "Onboarding", comment: "Label of the goal's date picker")
                  .foregroundStyle(.primary)
              }
            }
          }
        }
        .locksWhileSaving()
      } buttons: {
        StepButtons(
          skipLabel: booked
            ? Text("Not booked yet", tableName: "Onboarding")
            : Text(
              "I don’t know yet", tableName: "Onboarding",
              comment: "Answers the exam date question: the learner doesn't know the date yet"),
          skipIcon: .skip
        ) {
          let targetDate: Any = if let date { isoDay(date) } else { NSNull() }
          onAnswer(["question": "targetDate", "targetDate": targetDate])
        } onSkip: {
          onAnswer(["question": "targetDate", "targetDate": NSNull()])
        }
      }
    }
  }

  /// The exam isn't held in the picked month: each closest sitting, one tap away.
  @ViewBuilder
  private func noSittingRows(for date: Date) -> some View {
    if case .noSitting(let month, let closest) = problem,
      isoDay(date).prefix(7) == month.prefix(7)
    {
      Text(
        "No exam date in \(PlanDate.longText(month, month: true))",
        tableName: "Exam",
        comment: "An exam with no sitting in the learner's month")

      ForEach(closest, id: \.self) { sitting in
        if studyDate(sitting) != nil {
          Button {
            onAnswer(["question": "targetDate", "targetDate": sitting])
          } label: {
            Text(
              "Use \(PlanDate.format(sitting, .sentence, today: PlanDate.today()))",
              tableName: "Exam",
              comment: "[date-button] Moves the plan to one of the closest sittings")
          }
        }
      }
    }
  }

  /// Main's `SittingChoiceStep`: an exam held on several dates a year, the learner picks theirs.
  private func sittingChoice(_ choices: [String], estimated: Bool) -> some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: Text(
          "Which date is yours?", tableName: "Onboarding",
          comment: "Asks the learner which of an exam's open dates they'll sit"),
        description: estimated
          ? Text(
            "These are the expected dates until the notice confirms them. You take the exam on one of them.",
            tableName: "Onboarding",
            comment: "Under the estimated dates of an exam held several times a year")
          : Text(
            "This exam is held several times a year. You take it on one of these dates.",
            tableName: "Onboarding",
            comment: "Under the open dates of an exam held several times a year"))

      ChoiceRows(
        choices: choices.map {
          .init(value: $0, label: PlanDate.format($0, .row, today: PlanDate.today(), year: .always))
        },
        picked: pickedSitting
      ) { pickedSitting = $0 }
      .locksWhileSaving()
    } buttons: {
      StepButtons(
        skipLabel: Text(
          "Another date", tableName: "Onboarding", comment: "Picks another date than the exam's"),
        skipIcon: .calendar
      ) {
        if let pickedSitting {
          onAnswer(["question": "targetDate", "targetDate": pickedSitting])
        }
      } onSkip: {
        picksOtherDate = true
      }
    }
  }

  @ViewBuilder
  private func examDate(
    _ examDays: Components.Schemas.PathOnboarding.ExamDaysPayload,
    first: String,
    firstDay: Date
  ) -> some View {
    let estimated =
      examDays.estimated
      ? String(
        localized: LocalizedStringResource(
          "This is the expected date until the notice confirms it.", table: "Onboarding",
          comment: "Under an exam date estimated from past years"))
      : nil

    QuestionForm {
      StepHeader(
        subject: subject,
        title: examDays.days.count > 1
          ? Text(
            "Are these your exam dates?", tableName: "Onboarding",
            comment: "Asks the learner to confirm the days of an exam held over several days")
          : Text(
            "Is this your exam date?", tableName: "Onboarding",
            comment: "Asks the learner to confirm the exam's day"),
        description: estimated.map { Text($0) })

      Section {
        FlowLayout(spacing: 12) {
          ForEach(examDays.days, id: \.self) { day in
            DateLeaf(isoDate: day, size: .page, today: PlanDate.today())
          }
        }
        .listRowSeparator(.hidden)
      }
    } buttons: {
      StepButtons(
        skipLabel: Text(
          "Another date", tableName: "Onboarding", comment: "Picks another date than the exam's"),
        skipIcon: .calendar
      ) {
        onAnswer(["question": "targetDate", "targetDate": first])
      } onSkip: {
        picksOtherDate = true
      }
    }
  }
}

/// Why the goal's date can't be planned as it stands, as core says.
enum DateProblem: Equatable {
  case passed
  case today
  /// The exam isn't held in `month`; `closest` are the nearest sittings still open.
  case noSitting(month: String, closest: [String])

  init?(_ payload: Components.Schemas.PathOnboarding.DateProblemPayload?) {
    switch payload {
    case .PathOnboardingDateProblemPassed:
      self = .passed
    case .PathOnboardingDateProblemToday:
      self = .today
    case .PathOnboardingDateProblemUnknown: return nil
    case .PathOnboardingDateProblemNoSitting(let noSitting):
      self = .noSitting(month: noSitting.month, closest: noSitting.closest)
    case nil:
      return nil
    }
  }
}

enum GoalDate {
  /// A date that passed or is today can't be planned, so the date screen starts without it.
  static func kept(_ date: String?, problem: DateProblem?) -> String? {
    switch problem {
    case .passed, .today:
      nil
    case .noSitting, nil:
      date
    }
  }

  /// Core counts a goal's or draft's days in its zone, UTC without one, so date pickers do too.
  static func today(now: Date, timeZone: String?) -> String {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = timeZone.flatMap(TimeZone.init(identifier:)) ?? .gmt
    let parts = calendar.dateComponents([.year, .month, .day], from: now)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  /// The deadlines core accepts: after `today`, and no later than a plan reaches (3,650 days).
  static func range(today: String) -> ClosedRange<Date> {
    let calendar = Calendar.isoLocal
    let goalToday = UnderstoodRows.day(today) ?? calendar.startOfDay(for: .now)
    let tomorrow = calendar.date(byAdding: .day, value: 1, to: goalToday) ?? goalToday
    return tomorrow...(calendar.date(byAdding: .day, value: 3650, to: goalToday) ?? goalToday)
  }
}

extension Calendar {
  /// ISO dates are Gregorian whatever calendar the learner reads dates in, with days in their zone.
  static var isoLocal: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .current
    return calendar
  }
}

func isoDay(_ date: Date) -> String {
  let parts = Calendar.isoLocal.dateComponents([.year, .month, .day], from: date)
  return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
}

private struct FollowUpsQuestion: View {
  let draft: FollowUpDraft
  let previous: String
  let subject: String
  let questions: [String]
  let onAnswer: ([String: Any]) -> Void

  @State private var answers: [String]

  init(
    draft: FollowUpDraft, subject: String, questions: [String], initialAnswers: [String],
    onAnswer: @escaping ([String: Any]) -> Void
  ) {
    self.draft = draft
    previous = initialAnswers.first ?? ""
    self.subject = subject
    self.questions = questions
    self.onAnswer = onAnswer
    _answers = State(initialValue: draft.opening(questions: questions, answers: initialAnswers))
  }

  @Environment(GoalSetupFlow.self) private var flow

  var body: some View {
    let index = flow.followUpIndex
    if questions.indices.contains(index) {
      let question = Text(verbatim: questions[index])
      QuestionForm {
        StepHeader(subject: subject, title: question)
        Section {
          LabeledField(
            label: question,
            prompt: Text(
              "Your answer", tableName: "Onboarding", comment: "Box answering a follow-up question"),
            text: $answers[index], limit: onboardingAnswerLimit, hideLabel: true)
        }
        .locksWhileSaving()
      } buttons: {
        StepButtons(canContinue: !trimmed(answers[index]).isEmpty) {
          advance(from: index)
        } onSkip: {
          answers[index] = ""
          advance(from: index)
        }
      }
      .id(index)
    }
  }

  private func advance(from index: Int) {
    if index + 1 < questions.count {
      draft.keep(question: questions[index], previous: previous, answer: trimmed(answers[index]))
      flow.nextFollowUp()
    } else {
      onAnswer(["answers": answers.map(value), "question": "followUps"])
    }
  }
}

private struct ExamChoiceQuestion: View {
  let subject: String
  let choices: [Components.Schemas.ExamChoice]
  let onAnswer: ([String: Any]) -> Void

  @State private var picks: [String: [String]]

  init(
    subject: String, choices: [Components.Schemas.ExamChoice],
    onAnswer: @escaping ([String: Any]) -> Void
  ) {
    self.subject = subject
    self.choices = choices
    self.onAnswer = onAnswer
    _picks = State(
      initialValue: Dictionary(
        choices.map { ($0.group, $0.subjects) }, uniquingKeysWith: { first, _ in first }))
  }

  /// One choice that makes up the whole exam is the screen's question, with the buddy saying why.
  private var asked: Components.Schemas.ExamChoice? {
    choices.count == 1 && choices.first?.required == true ? choices.first : nil
  }

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: asked.map {
          Text.examChoiceQuestion(group: $0.group, take: $0.take, unavailable: $0.unavailable)
        }
          ?? Text(
            "Subjects", tableName: "Onboarding", comment: "Exam subjects to choose or review"),
        says: asked.map { _ in
          Text(
            "Each option is a different exam, so I need yours to build your plan.",
            tableName: "Onboarding",
            comment: "The buddy, under an exam's required choice, such as which subject test")
        }
      )

      ForEach(choices, id: \.group) { choice in
        let question =
          asked == nil
          ? Text.examChoiceQuestion(
            group: choice.group, take: choice.take, unavailable: choice.unavailable) : nil
        let options = choice.options.map {
          GoalPlan.ExamChoice.Option(
            fixedPick: $0.fixedPick, name: $0.name, shortName: $0.shortName)
        }

        UnavailableChoice(group: choice.group, names: choice.unavailable)
        if choice.take > 1 {
          Section {
            if !takesAnyOption(take: choice.take, options: choice.options.count) {
              ExamPickLimit(take: choice.take)
                .listRowSeparator(.hidden)
                .layoutSectionText()
            }

            ExamOptionChecks(
              options: options, take: choice.take,
              picked: Binding(
                get: { picks[choice.group] ?? [] },
                set: { picks[choice.group] = $0 }))
          } header: {
            if let question {
              SectionTitle(question)
            }
          }
        } else {
          ChoiceRows(
            choices: options.map { option in
              .init(
                value: option.name,
                label: option.shortName ?? option.name,
                detail: nil)
            },
            picked: picks[choice.group]?.first,
            header: question
          ) { name in
            picks[choice.group] = [name]
          }
        }
      }
      .locksWhileSaving()

    } buttons: {
      StepButtons(
        canContinue: choices.allSatisfy { !(picks[$0.group] ?? []).isEmpty },
        skipLabel: Text(
          "Decide later", tableName: "Onboarding", comment: "Leaves an exam's choice for later"),
        skipIcon: .skip,
        onContinue: submit,
        onSkip: choices.contains(where: \.required)
          ? nil : { onAnswer(["choices": NSNull(), "question": "examChoice"]) })
    }
  }

  private func submit() {
    let chosen = choices.compactMap { choice -> [String: Any]? in
      let subjects = choice.options.map(\.name).filter((picks[choice.group] ?? []).contains)
      return subjects.isEmpty ? nil : ["group": choice.group, "subjects": subjects]
    }

    // A screen Back reopens after research left the exam no choice has nothing to pick.
    onAnswer([
      "choices": chosen.isEmpty ? NSNull() : chosen,
      "question": "examChoice",
      "timeZone": TimeZone.current.identifier,
    ])
  }
}

/// "Not sure" is still an answer: a short test finds it.
private struct LevelQuestion: View {
  @Environment(\.locale) private var locale

  let subject: String
  let testMinutes: Int
  let onAnswer: ([String: Any]) -> Void

  @State var picked: String?

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: Text(
          "How much do you already know?", tableName: "Onboarding", comment: "Onboarding question"),
        says: Text(
          "This tells me where your lessons should start.", tableName: "Onboarding",
          comment: "The buddy, under the question of how much the learner already knows"))

      ChoiceRows(
        choices: LevelChoices.all(testMinutes: testMinutes, locale: locale), picked: picked
      ) { level in
        picked = level
      }
      .locksWhileSaving()
    } buttons: {
      StepButtons(canContinue: picked != nil) {
        picked.map(answer)
      } onSkip: {
        onAnswer(["level": NSNull(), "question": "level"])
      }
    }
  }

  /// "Not sure, give me a short test" asks for the test, so onboarding opens it without offering it
  /// again.
  private func answer(_ level: String) {
    guard let level = LevelChoices.answer(level) else {
      onAnswer(["level": NSNull(), "question": "level", "requestPlacement": true])
      return
    }

    onAnswer(["level": level, "question": "level"])
  }
}

/// Main's `OnboardingOwnLevel`: the level a learner says they have.
enum OwnLevel: String {
  case none, basic, intermediate, advanced

  var label: LocalizedStringResource {
    switch self {
    case .none:
      LocalizedStringResource(
        "Nothing, I’m just starting", table: "Onboarding", comment: "Level choice")
    case .basic:
      LocalizedStringResource("The basics", table: "Onboarding", comment: "Level choice")
    case .intermediate:
      LocalizedStringResource("I studied it before", table: "Onboarding", comment: "Level choice")
    case .advanced:
      LocalizedStringResource("I know it well", table: "Onboarding", comment: "Level choice")
    }
  }
}

enum LevelChoices {
  /// "Not sure": placement finds the level instead.
  static let quickTest = "quickTest"

  /// The short test gives its length once it's known: a course start reads it with its course.
  static func all(testMinutes: Int?, locale: Locale) -> [ChoiceRows<String>.Choice] {
    func title(_ resource: LocalizedStringResource) -> String {
      var label = resource
      label.locale = locale
      return String(localized: label)
    }

    return [
      .init(
        value: OwnLevel.none.rawValue,
        label: title(OwnLevel.none.label),
        detail: Text(
          "Start at the beginning of the topic", tableName: "Onboarding")),
      .init(
        value: OwnLevel.basic.rawValue,
        label: title(OwnLevel.basic.label),
        detail: Text("I know a few things", tableName: "Onboarding", comment: "Level choice detail")
      ),
      .init(
        value: OwnLevel.intermediate.rawValue,
        label: title(OwnLevel.intermediate.label),
        detail: Text("Skip what I already know", tableName: "Onboarding")),
      .init(
        value: OwnLevel.advanced.rawValue,
        label: title(OwnLevel.advanced.label),
        detail: Text(
          "Only what’s new or hard", tableName: "Onboarding", comment: "Level choice detail")),
      .init(
        value: quickTest,
        label: title(
          LocalizedStringResource(
            "Not sure, give me a short test", table: "Onboarding", comment: "Level choice")),
        detail: testMinutes.map { minutes in
          Text(
            "About \(studyDuration(minutes: minutes))", tableName: "Onboarding",
            comment: "[duration] How long the onboarding test is expected to take.")
        }),
    ]
  }

  /// The level as the API takes it: nil for the quick test.
  static func answer(_ choice: String) -> String? {
    choice == quickTest ? nil : choice
  }

  static func choice(_ answer: Components.Schemas.PathOnboardingAnswerInputLevel) -> String? {
    answer.requestPlacement == true ? quickTest : answer.level?.rawValue
  }
}

private struct SubjectsLevelQuestion: View {
  let subject: String
  let subjects: [Components.Schemas.PathOnboarding.ExamSubjectsPayloadPayload]
  let onAnswer: ([String: Any]) -> Void

  @State var known: Set<String> = []

  var body: some View {
    QuestionForm {
      StepHeader(
        subject: subject,
        title: Text(
          "Which subjects do you already know well?", tableName: "Onboarding",
          comment: "Onboarding question for an exam with several subjects"),
        description: Text(
          "Your plan skips their basics.", tableName: "Onboarding",
          comment:
            "Under the known subjects question: the plan skips the basics of the subjects picked"
        ))

      Section {
        ForEach(subjects, id: \.name) { item in
          let isKnown = known.contains(item.name)

          ChoiceRow(
            Text(verbatim: item.shortName ?? item.name), picks: .several, isPicked: isKnown
          ) {
            if isKnown {
              known.remove(item.name)
            } else {
              known.insert(item.name)
            }
          }
        }
      }
      .locksWhileSaving()

    } buttons: {
      StepButtons {
        onAnswer([
          "knownSubjects": subjects.map(\.name).filter(known.contains), "level": NSNull(),
          "question": "level",
        ])
      } onSkip: {
        onAnswer(["level": NSNull(), "question": "level"])
      }
    }
  }
}

/// The buddy is offered once, in the learner's first onboarding: Zu chosen, its name a field in its
/// card, one Continue.
struct BuddyQuestion: View {
  let onAnswer: ([String: Any]) -> Void
  var failures = 0

  @Environment(\.answerNote) private var note
  @State private var reportsSaveProblem = false
  @State var kind: BuddyKind = .zu
  @State var name = ""

  var body: some View {
    QuestionForm {
      StepHeader(
        title: Text("Choose your buddy", tableName: "Onboarding", comment: "Onboarding step"),
        description: Text(
          "Your AI study buddy will guide you through your first lesson and plan.",
          tableName: "Onboarding", comment: "Under the buddy step"))

      BuddyPickerSections(kind: $kind, name: $name)
        .onSubmit(submit)
        .locksWhileSaving()
    } buttons: {
      StepButtons(onContinue: submit)
    }
    .environment(\.answerNote, saveNote)
    .feedbackSheet(
      isPresented: $reportsSaveProblem,
      context: FeedbackContext(screen: "answers-save-error", reportType: .saveFailure),
      isReport: true)
  }

  private var saveNote: BarNote? {
    guard failures > 0 else { return note }
    return SetupNote.unsent(
      failures: failures, retry: submit, report: { reportsSaveProblem = true }
    ).barNote
  }

  private func submit() {
    onAnswer(["buddy": ["kind": kind.rawValue, "name": value(name)], "question": "buddy"])
  }
}
