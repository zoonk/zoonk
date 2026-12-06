import SwiftUI

extension PracticeHooks {
  static func routed(by router: AppRouter, voice: VoiceServices) -> PracticeHooks {
    PracticeHooks(
      navigate: { destination in
        switch destination {
        case .lesson(let lessonId):
          router.open(.lesson(lessonId: lessonId))
        case .mistakePractice(let scope):
          router.open(.mistakePractice(scope))
        case .pattern(let patternId):
          router.open(.pattern(patternId: patternId))
        case .checkpoint(let blockId, let sessionId):
          router.open(.checkpoint(blockId: blockId, sessionId: sessionId))
        case .challenge(let planItemId, let sessionId, let blockId):
          router.open(.challenge(planItemId: planItemId, sessionId: sessionId, blockId: blockId))
        case .mock(let blockId, let sessionId):
          router.open(.mock(blockId: blockId, sessionId: sessionId))
        case .plan:
          router.showRoot(of: .plan)
        case .subscription:
          router.present(.subscription)
        case .today:
          router.showRoot(of: .today)
        }
      },
      askButton: { target in
        AnyView(TutorAskButton(target).tutorAskIcon())
      },
      checkpointCall: PracticeCheckpointCall(
        read: { blockId, token in
          try await voice.liveCalls.checkpointCall(blockId: blockId, token: token)
        },
        screen: { blockId in AnyView(ConversationScreen(checkpointBlockId: blockId)) }))
  }
}

extension TutorAskButton {
  init(_ target: PracticeAskTarget) {
    switch target {
    case .question(let itemId, let question, let blockId, let answered, let mistakeId):
      self.init(
        scope: .item(itemId: itemId, blockId: blockId, answered: answered, mistakeId: mistakeId),
        quote: question)
    case .lesson(let lesson):
      self.init(
        scope: .lesson(lessonId: lesson.id, stepIds: [], suggestions: TutorSuggestion.lesson),
        quote: lesson.title)
    }
  }
}

extension TutorPlaces {
  static func routed(by router: AppRouter, onboarding: OnboardingStore) -> TutorPlaces {
    TutorPlaces { place in
      switch place {
      case .account:
        router.present(.signIn)
      case .memory:
        router.present(.account(.memory))
      case .subscription:
        router.present(.subscription)
      case .sendGoal(let goal):
        router.startGoal(SentGoal(words: goal), onboarding: onboarding)
      case .course(let courseId, let title):
        router.open(.course(courseId: courseId, title: title))
      case .chapterTest(let chapterId):
        router.open(.testOut(chapterId: chapterId))
      case .chooseFocus(let goalId):
        router.open(.focusTest(goalId: goalId))
      case .call(let conversationId):
        router.open(.conversation(conversationId: conversationId))
      case .practiceCall(let call):
        router.present(.practiceCall(call))
      case .mockChooser:
        router.open(.mockChooser)
      case .subject(let subjectKey):
        router.open(.subject(subjectKey: subjectKey))
      case .mistakes:
        router.open(.mistakes)
      case .pronunciation(let goalId):
        router.open(.pronunciation(goalId: goalId))
      case .statistics:
        router.open(.statistics())
      case .energy:
        router.open(.statistics(section: .energy))
      case .logbook:
        router.open(.logbook)
      case .mission(let opens):
        switch opens {
        case .StudyMissionOpensUnknown: break
        case .StudyMissionOpensBlock(let block):
          Task { await router.open(blockID: block.blockId) }
        case .StudyMissionOpensPronunciation:
          router.open(.pronunciation())
        case .StudyMissionOpensCall(let call):
          router.open(.languageUnit(chapterId: call.chapterId))
        case .StudyMissionOpensBuddy:
          router.select(.buddy)
        case .StudyMissionOpensAreaPractice(let area):
          router.open(.chapter(chapterId: area.areaId))
        case .StudyMissionOpensMockChooser:
          router.open(.mockChooser)
        }
      case .missionStep(let destination):
        router.openStudy(destination)
      }
    }
  }
}

extension LessonPlayerRoutes {
  static func routed(by router: AppRouter) -> LessonPlayerRoutes {
    LessonPlayerRoutes(
      signIn: { router.present(.signIn) },
      startCourse: { courseId, chapterId in
        router.open(.courseStart(courseId: courseId, chapterId: chapterId))
      },
      startGoal: { goal in router.open(.startGoal(goal: goal)) })
  }
}
