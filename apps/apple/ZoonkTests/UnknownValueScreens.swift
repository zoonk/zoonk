import SwiftUI

@testable import Zoonk

/// What a screen draws for a value that reaches it as one the app doesn't know. Every other field
/// in `unknown-values.json` is left out before a screen gets it, which the sweep sees by itself.
@MainActor
enum UnknownValueScreens {
  /// Whether the part of `answer` that holds the new value of `field` is drawn without saying
  /// anything about it. Nil for a field with nothing to check here.
  static func leavesOut(_ field: String, in answer: UnknownValueTests.Answer) -> Bool? {
    field.hasSuffix(".baseMapId") ? asksForNewMap(answer.got) : checks[field]?(answer.got)
  }

  static var fields: Set<String> { Set(checks.keys) }

  private static let checks: [String: @MainActor (Any) -> Bool] = [
    "BrandProfile.kind": brandOfNewKind,
    "BrandRequest.files.kind": check(
      BrandRequest.File.self, isNew: { !$0.isPhoto },
      isLeftOut: { String(localized: $0.label) == "Your file" }),
    "BrandSummary.kind": brandOfNewKind,
    "ChallengeWin.kind": check(
      ChallengeWin.self, isNew: { $0.kind == .unrecognized },
      isLeftOut: { win in
        var (new, challenge) = (win, win)
        (new.title, challenge.title, challenge.kind) = (nil, nil, .boss)
        return new.name == challenge.name
      }),
    "ChapterMindMapStatus.status": check(
      ChapterMindMap.Status.self, isNew: { $0 == .unavailable }, isLeftOut: { !$0.isOnItsWay }),
    "ChapterMindMap.status": check(
      ChapterMindMap.self, isNew: { $0.status == .unavailable },
      isLeftOut: { !$0.canMakeNow && !$0.needsAttention }),
    "ExamSpeakingFeedback.criteria.standing": check(
      ExamSpeakingSteps.Grade.self, isNew: { $0.standing == .unrecognized },
      isLeftOut: { ExamCriteriaStep.standingText($0.standing, level: .b2) == nil }),
    "GoalMindMap.status": check(
      GoalMindMaps.self, isNew: { !$0.chapters.isEmpty },
      isLeftOut: { maps in
        maps.chapters.count { $0.status == .unavailable } == 1
          && !maps.notMade.contains { $0.status == .unavailable }
      }),
    "FollowableBrand.kind": brandOfNewKind,
    "FollowedBrand.kind": brandOfNewKind,
    // The row keeps its words, with no icon beside them.
    "GuideRow.icon": check(
      GuideBlock.Rows.self,
      isNew: { $0.rows.contains { [Contract.unknownValue, unknownValue].contains($0.icon) } },
      isLeftOut: { block in
        block.rows.contains { $0.icon != nil && ProcessIcons.symbol(for: $0.icon) == nil }
      }),
    // An instrument of a new family is drawn as a note, and played rather than sung.
    "InstrumentChoice.family": { answer in
      let choices = check(
        InstrumentChoice.self, isNew: { $0.family == .unrecognized },
        isLeftOut: { new in
          var bowed = new
          bowed.family = .bowed
          return PlayedLevel(new) == .played
            && !drawsAlike(new, bowed) { InstrumentMark(instrument: $0) }
        })
      let courses = check(
        CourseInstrument.self, isNew: { !$0.isSung }, isLeftOut: { PlayedLevel($0) == .played })
      return choices(answer) || courses(answer)
    },
    "InstrumentChoice.id": check(
      InstrumentChoice.self, isNew: { $0.id == .unrecognized },
      isLeftOut: { new in
        var known = new
        known.id = .cello
        return [new].pickable.isEmpty && [known].pickable.count == 1
          && drawsAlike(new, known) { InstrumentMark(instrument: $0) }
      }),
    "MemoryFact.origin": unsourcedFact,
    "MemorySource.kind": unsourcedFact,
    "Mistake.cause": check(
      Components.Schemas.MistakeCause.self, isNew: { $0 == .unrecognized },
      isLeftOut: { $0.label == nil }),
    "OnboardingMission.key": sentMissions,
    "OnboardingMissions.finished": sentMissions,
    "OnboardingMissions.next.mission": sentMissions,
    "OnboardingMissions.next.step": sentMissions,
    "OnboardingStep.key": sentMissions,
    "OnboardingStepOpens": sentMissions,
    "OnboardingStep.blockedBy": { answer in
      let sent = parts(Components.Schemas.OnboardingMissions.self, in: answer)
        .compactMap { OnboardingMissions($0) }
      return check(
        OnboardingMissions.Step.self, isNew: { $0.blockedBy == .unrecognized },
        isLeftOut: { !$0.canOpen && $0.blockedReason(in: .courses) == nil })([answer, sent])
    },
    "PathSyllabusSubject.notPlannedReason": check(
      SyllabusSubject.self, isNew: { $0.notPlannedReason == unknownValue },
      isLeftOut: { saysOnlyNotPlanned($0.notPlannedReason) }),
    "PathSyllabusTopic.notPlannedReason": check(
      SyllabusSubject.Topic.self, isNew: { $0.notPlannedReason == unknownValue },
      isLeftOut: { saysOnlyNotPlanned($0.notPlannedReason) }),
    // Its drawing, sound and limits come with it, so an instrument added later plays like the rest.
    "PlayInstrument.id": check(
      PlayScore.self, isNew: { $0.instrument.id == Contract.unknownValue },
      isLeftOut: { new in
        guard let sent = try? JSONEncoder().encode(new),
          let known = try? JSONDecoder().decode(
            PlayScore.self,
            from: Data(
              String(decoding: sent, as: UTF8.self)
                .replacing(Contract.unknownValue, with: "guitar").utf8))
        else { return false }
        return known.instrument.id == "guitar"
          && drawsAlike(new, known) { PlayBridgePicture(score: $0) }
      }),
    "ReadyLesson.kind": check(
      ReadyLesson.self, isNew: { $0.kind == .unrecognized },
      isLeftOut: { ReadyLessonRow.symbol($0.kind) == ReadyLessonRow.symbol(.learn) }),
    "SketchAssessment.subject": { answer in
      let sent = parts(Components.Schemas.SketchAssessment.self, in: answer).compactMap {
        try? ActivityAnswer(encoding: ["assessment": $0])
      }
      return check(
        ActivityAnswer.self,
        isNew: {
          [Contract.unknownValue, unknownValue].contains($0.value["assessment"]?.string("subject"))
        },
        isLeftOut: { drawing in
          guard let shown = PracticeAssessment(sketch: drawing) else { return false }
          return drawing.value["assessment"]?["points"]
            == .array(shown.points.map(JSONValue.string))
        })([answer, sent])
    },
    "SpeakingPaperTask.mode": speakingPaper(\.mode, isNew: .unrecognized, known: .monologue),
    "SpeakingPaperTask.stimulus": speakingPaper(\.stimulus, isNew: .unrecognized, known: .topic),
    "SpeakingTask.mode": speakingTask(\.mode, isNew: .unrecognized, known: .monologue),
    "SpeakingTask.stimulus": speakingTask(\.stimulus, isNew: .unrecognized, known: .topic),
    "SpeakingTask.role": check(
      Components.Schemas.SpeakingTask.self, isNew: { $0.role == .unrecognized },
      isLeftOut: { CharacterRow.role($0.role) == nil }),
    "SpeakingPaperTask.role": check(
      Components.Schemas.SpeakingPaperTask.self, isNew: { $0.role == .unrecognized },
      isLeftOut: { SpeakingPaperSection.role($0.role) == nil }),
    "TeachingChange.form": check(
      Components.Schemas.TeachingChange.self, isNew: { $0.form == .unrecognized },
      isLeftOut: { $0.form.title == nil }),
    "TutorFigure.form": { answer in
      guard let change = parts(Components.Schemas.TeachingChange.self, in: answer).first else {
        return false
      }
      return check(
        Components.Schemas.TutorFigure.self, isNew: { $0.form == .unrecognized },
        isLeftOut: { new in
          var known = new
          known.form = .diagram
          return drawsAlike(new, known) {
            TutorTeachingCard(change: change, figure: $0, decisions: TutorPlanDecisions()) { _ in
              true
            }
          }
        })(answer)
    },
    "WeeklyRecap.turnaround.reason": turnaround(\.reason, isNew: .unrecognized, known: .gold),
    "WeeklyRecap.turnaround.state": turnaround(\.state, isNew: .unrecognized, known: .solid),
    // Its estimate says nothing about the minimum, as one the API hasn't judged.
    "WrittenPartPoints.standing": check(
      WrittenPartPoints.self, isNew: { $0.standing == .unrecognized },
      isLeftOut: { new in
        var (none, met) = (new, new)
        (none.standing, met.standing) = (nil, .met)
        return picture(WrittenStandingLine(part: new)) == picture(WrittenStandingLine(part: none))
          && picture(WrittenStandingLine(part: met)) != picture(WrittenStandingLine(part: none))
      }),
  ]

  /// Its row and its page say what a company's do, and its mark keeps quiet letters: nobody is named
  /// as who made it.
  private static let brandOfNewKind = check(
    Brand.self, isNew: { $0.kind == .unrecognized },
    isLeftOut: { new in
      let (company, zoonks) = (brand(new, kind: .company), brand(new, kind: .zoonk))
      return new.rowLine == company.rowLine && new.rowLine != zoonks.rowLine
        && new.madeByNote == nil && zoonks.madeByNote != nil
        && drawsAlike(new, zoonks) { CompanyMark($0) }
    })

  private static func brand(_ brand: Brand, kind: Brand.Kind) -> Brand {
    Brand(
      id: brand.id, slug: brand.slug, name: brand.name, kind: kind, line: brand.line,
      logoURL: brand.logoURL, color: brand.color, domain: brand.domain)
  }

  /// The exam page's speaking tasks draw the same whatever the value.
  private static func speakingPaper<Value: Equatable>(
    _ field: WritableKeyPath<Components.Schemas.SpeakingPaperTask, Value>, isNew new: Value,
    known: Value
  ) -> @MainActor (Any) -> Bool {
    check(
      Components.Schemas.SpeakingPaper.self,
      isNew: { $0.tasks.contains { $0[keyPath: field] == new } },
      isLeftOut: { paper in
        var other = paper
        for index in other.tasks.indices { other.tasks[index][keyPath: field] = known }
        return drawsAlike(paper, other) { SpeakingPaperSection(paper: $0, goalId: "1") }
      })
  }

  /// Whom an exam's call is with draws the same whatever the value.
  private static func speakingTask<Value: Equatable>(
    _ field: WritableKeyPath<Components.Schemas.SpeakingTask, Value>, isNew new: Value, known: Value
  ) -> @MainActor (Any) -> Bool {
    { answer in
      let conversations = check(
        LanguageConversation.self,
        isNew: { $0.speakingTask?.task[keyPath: field] == new },
        isLeftOut: { conversation in
          var other = conversation
          other.examTask?.value1.task[keyPath: field] = known
          return drawsAlike(conversation, other) {
            CharacterRow(intro: CallIntro($0), isTalking: false)
          }
        })
      let intros = check(
        Components.Schemas.LanguageConversationIntro.self,
        isNew: { $0.examTask?.value1.task[keyPath: field] == new },
        isLeftOut: { intro in
          var other = intro
          other.examTask?.value1.task[keyPath: field] = known
          return drawsAlike(intro, other) { CharacterRow(intro: CallIntro($0), isTalking: false) }
        })
      return conversations(answer) || intros(answer)
    }
  }

  /// The week's sheet names the topic that grew and its two numbers, whatever the value.
  private static func turnaround<Value: Equatable>(
    _ field: WritableKeyPath<Components.Schemas.WeeklyRecap.TurnaroundPayload, Value>,
    isNew new: Value, known: Value
  ) -> @MainActor (Any) -> Bool {
    check(
      WeeklyRecap.self, isNew: { $0.turnaround?[keyPath: field] == new },
      isLeftOut: { recap in
        var other = recap
        other.turnaround?[keyPath: field] = known
        return drawsAlike(recap, other) { WeekAdded(recap: $0) {} }
      })
  }

  private static func drawsAlike<Value>(
    _ one: Value, _ other: Value, @ViewBuilder _ screen: (Value) -> some View
  ) -> Bool {
    guard let drawn = picture(screen(one)) else { return false }
    return drawn == picture(screen(other))
  }

  private static func picture(_ view: some View) -> Data? {
    let view = view.frame(width: 360).environment(AppRouter())
    return ImageRenderer(content: view).uiImage?.pngData() ?? pictureInWindow(view)
  }

  /// Before macOS 27.3 (CI's Mac), `ImageRenderer` draws nothing for a view that moves VoiceOver's
  /// focus with `accessibilityFocused`, such as the tutor's teaching card. A window draws it as the
  /// app shows it, but it isn't the first choice: a few screens come out a few pixels apart from
  /// one window to the next.
  private static func pictureInWindow(_ view: some View) -> Data? {
    guard
      let scene = UIApplication.shared.connectedScenes.first(where: { $0 is UIWindowScene })
        as? UIWindowScene
    else { return nil }
    let page = UIHostingController(rootView: view)
    page.safeAreaRegions = []
    let window = UIWindow(windowScene: scene)
    window.frame.size = page.sizeThatFits(
      in: CGSize(width: 360, height: CGFloat.greatestFiniteMagnitude))
    window.rootViewController = page
    window.isHidden = false
    defer {
      window.isHidden = true
      window.rootViewController = nil
      window.windowScene = nil
    }
    window.layoutIfNeeded()
    var isComplete = false
    let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
      isComplete = window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
    }
    return isComplete ? image.pngData() : nil
  }

  /// A map's drawing is asked for by the name the API sent, so one added later loads like any other
  /// (`BaseMapStoreTests`).
  private static let asksForNewMap = check(
    LessonMapVisual.self, isNew: { $0.baseMapId == Contract.unknownValue }, isLeftOut: { _ in true }
  )

  private static let unknownValue = "__unknown_api_value__"

  /// An answer that carries the missions as sent is only ever read as `OnboardingMissions`, which
  /// goes without what this version doesn't know.
  private static let sentMissions = check(
    Components.Schemas.OnboardingMissions.self, isNew: { _ in true },
    isLeftOut: { sent in
      OnboardingMissions(sent).map { !"\($0)".contains("unrecognized") } == true
    })

  /// Its row says only its day.
  private static let unsourcedFact = check(
    MemoryFact.self, isNew: { $0.source == nil }, isLeftOut: { _ in true })

  private static func saysOnlyNotPlanned(_ reason: String?) -> Bool {
    planOutsideReason(reason, module: false) == planOutsideReason(nil, module: false)
  }

  private static func check<Part>(
    _ part: Part.Type, isNew: @escaping @MainActor (Part) -> Bool,
    isLeftOut: @escaping @MainActor (Part) -> Bool
  ) -> @MainActor (Any) -> Bool {
    { answer in
      let new = parts(part, in: answer).filter(isNew)
      return !new.isEmpty && new.allSatisfy(isLeftOut)
    }
  }

  private static func parts<Part>(_ part: Part.Type, in value: Any) -> [Part] {
    if let part = value as? Part { return [part] }
    return Mirror(reflecting: value).children.flatMap { parts(part, in: $0.value) }
  }
}
