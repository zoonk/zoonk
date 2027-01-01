import Foundation

enum AppRoute: Hashable, Identifiable {
  case stages(chapters: Bool = false)
  case subject(subjectKey: String)
  case chapter(chapterId: String)
  case languageUnit(chapterId: String)
  /// `subjectKey` opens it at that subject's maps.
  case mindMaps(subjectKey: String? = nil)
  /// `speaking` opens it at its Speaking section.
  case exam(speaking: Bool = false)
  case mockChooser
  case mistakes
  /// `saved` opens it on its Saved tab.
  case lessons(saved: Bool = false)
  case speaking
  case speakingExam
  case speakingCalls
  /// `section` opens that statistics page beside the overview where the window has room.
  case statistics(section: StatsSection? = nil)
  case skillTest(SkillTestRoute)
  case ownPage(tab: PersonTab = .experience, step: PageStep? = nil, skill: String? = nil)
  case ownProject(String)
  case person(String, tab: PersonTab? = nil)
  case personProject(PeopleStore.Item)
  case personSkill(PeopleStore.Item)
  case ownDomain
  case brands
  case brand(slug: String, tab: BrandTab = .courses, topic: String? = nil)
  case product(slug: String, brandSlug: String, tab: ProductTab = .about)
  /// One of the courses on a company's page.
  case brandCourse(slug: String, brandSlug: String)
  case job(slug: String, brandSlug: String)
  case catalog
  case course(courseId: String, title: String)
  /// Search as a page, for a visitor, whose frame has no Search tab.
  case search

  case session
  /// The buddy's glasses and Challenge wins, pushed over the buddy.
  case collection
  /// `fromCatalog`: started from a public catalog page (its Library page, or "Try a lesson" on a
  /// course or chapter), where main asks its first question. `stop`: a block's stop the lesson opens,
  /// started with its run, so the lesson opens before its block exists. `tried`: a lesson to try,
  /// and where it was opened, so it counts for that goal and its end leads back there. `goalId`: a
  /// goal's lesson 1, opened from its setup or Learn's wait for it, so it counts for that goal even
  /// when another is active.
  case lesson(
    lessonId: String, sessionId: String? = nil, fromCatalog: Bool = false,
    activated: Bool = false, blockId: String? = nil, stop: StopPlace? = nil,
    firstAnswer: String? = nil, tried: TriedLesson? = nil, goalId: String? = nil)
  case questionBlock(sessionId: String, blockId: String)
  case mistakePractice(MistakePracticeScope = .notebook)
  case testOut(TestOutOpening)
  /// `startsTest` opens on the first question, for a learner who already chose to start.
  case focusTest(goalId: String?, startsTest: Bool = false)
  /// A learn course's test of what the learner knows, or a language course's walk through its
  /// topics.
  case placementTest(goalId: String)
  /// A language course's level test, beside the next level's test-out; `testOutFirst` picks the
  /// test-out, as a lesson's "Test out of" offer does.
  case levelTest(goalId: String, testOutFirst: Bool = false)
  case challenge(planItemId: String, sessionId: String? = nil)
  case checkpoint(blockId: String, sessionId: String? = nil)
  /// `start`: what opening it answered, from the tap that opened it.
  case essay(blockId: String, start: WritingStart? = nil)
  /// A past written answer, read as its result was.
  case writingAnswer(attemptId: String)
  case mock(blockId: String, sessionId: String? = nil)
  /// A chapter's map full screen, on the goal that opened it.
  case mindMap(goalId: String, chapterId: String)
  /// The Mind maps page's reader: a goal's tab of maps one per screen, from `start` or this device's
  /// place.
  case mindMapStudy(goalId: String, tab: GoalMindMaps.Tab, start: MindMapPosition? = nil)
  /// A map the learner asked for, at its one address: its wait, then the map.
  case ownMindMap(id: String)
  /// A public map's page, anyone's to open.
  case publicMindMap(slug: String)
  /// A private map someone shared by link.
  case sharedMindMap(code: String)
  case pronunciation(goalId: String? = nil)
  case conversation(conversationId: String)
  case call(CallSource)
  /// `goal` only fills the box: reading the words waits for the learner's tap. `draftId` opens a
  /// goal typed before and not confirmed yet.
  case startGoal(goal: String? = nil, draftId: String? = nil)
  /// `tailor` opens every setup question still left, also once lesson 1 was started.
  case goalSetup(goalId: String, tailor: Bool = false)
  /// What the learner brings to a company, answered with what it makes.
  case ask(BrandAsk)
  /// `job` is one of an exam page's jobs, phases or papers, by name.
  case courseStart(courseId: String, chapterId: String? = nil, job: String? = nil)
  case explain(goalId: String)
  case planLink(planId: String)
  /// The whole onboarding missions one write just finished, played once over where the press went.
  case missionDone([MissionMoment])

  enum Presentation {
    case push
    case task
  }

  enum Requirement {
    case none
    case resolvedSession
    /// A session, a guest's included.
    case account
    /// An account of their own: what it opens is kept for good or shown to others.
    case ownAccount
    case history
    case followedGoal

    func isMet(by summary: LearnerSummary) -> Bool {
      switch self {
      case .none, .resolvedSession, .account, .ownAccount, .history: true
      case .followedGoal: !summary.followedGoals.isEmpty
      }
    }
  }

  var id: Self { self }

  var presentation: Presentation {
    switch self {
    case .stages, .subject, .chapter, .languageUnit, .mindMaps, .exam, .mockChooser,
      .mistakes,
      .lessons, .speaking, .speakingExam, .speakingCalls, .statistics, .catalog, .course, .search,
      .collection, .brands, .brand,
      .brandCourse, .product, .job, .person, .personProject, .personSkill, .ownPage, .ownProject,
      .ownDomain:
      .push
    default:
      .task
    }
  }

  /// The catalog has its own signed-out view.
  var requirement: Requirement {
    switch self {
    case .courseStart, .startGoal, .lesson, .planLink:
      .resolvedSession
    case .mistakes, .lessons:
      .history
    case .stages, .subject, .exam, .mockChooser, .speaking, .speakingExam, .speakingCalls:
      .followedGoal
    case .ownPage, .ownProject, .ownDomain, .skillTest:
      .ownAccount
    // Every learner makes maps of their own, whatever their goal.
    case .chapter, .languageUnit, .mindMaps, .statistics, .collection, .ownMindMap,
      .session, .questionBlock, .mistakePractice,
      .testOut, .focusTest, .placementTest, .levelTest,
      .challenge, .checkpoint, .essay, .writingAnswer, .mock, .mindMap, .mindMapStudy,
      .pronunciation, .call, .conversation, .goalSetup, .explain:
      .account
    case .catalog, .course, .search, .brands, .brand, .brandCourse, .product, .job, .person,
      .personProject, .personSkill, .publicMindMap, .sharedMindMap, .ask, .missionDone:
      .none
    }
  }

  var studyTab: AppTab? {
    AppTab.sidebarPlaces.first { $0.studyRoute == self }
  }
}
