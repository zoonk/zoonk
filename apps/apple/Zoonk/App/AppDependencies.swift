import SwiftUI

@MainActor
struct AppDependencies {
  let baseMapStore: BaseMapStore
  let skillTests: SkillTestStore
  let peopleStore: PeopleStore
  let brandsStore: BrandsStore
  let buddyStore: BuddyStore
  let cache: AppCache
  let certificatesStore: CertificatesStore
  let codeRuns: CodeRuns
  let completedLessonsStore: CompletedLessonsStore
  let countryCatalogStore: CountryCatalogStore
  let courseCatalogStore: CourseCatalogStore
  let examStore: ExamStore
  let explainStore: ExplainStore
  let goalContentStore: GoalContentStore
  let imageLoader: ImageLoader
  let jobPlansStore: JobPlansStore
  let learnerSummaryStore: LearnerSummaryStore
  let lessonPlayer: LessonPlayerDependencies
  let mindMapsStore: MindMapsStore
  let ownMindMapsStore: OwnMindMapsStore
  let onboardingStore: OnboardingStore
  let passkeysStore: PasskeysStore
  let planStore: PlanStore
  let practiceStore: PracticeStore
  let progressStore: ProgressStore
  let savedLessonsStore: SavedLessonsStore
  let sessionStore: SessionStore
  let settingsStore: SettingsStore
  let studyRemindersStore: StudyRemindersStore
  let studySessionStore: StudySessionStore
  let subscriptionStore: AppStoreSubscriptionStore
  let learnStore: LearnStore
  let tutorStore: TutorStore
  let voice: VoiceServices
  let readyLessonsStore: ReadyLessonsStore
  let onboardingMissionsStore: OnboardingMissionsStore
  let missionMoments: MissionMomentInbox
  let messageLanguage: MessageLanguage

  static func live(configuration: AppConfiguration = .current) -> AppDependencies {
    let clients = APIClientFactory.live(baseURL: configuration.apiBaseURL)
    let sessionStore = SessionStore(
      api: AccountAPI(clients: clients),
      credentialStore: SessionCredentialStore(),
      googleAuthentication: GoogleAuthenticationClient(),
      buddyTabMemory: BuddyTabMemory(defaults: .standard),
      lastLogin: LastLoginMemory(defaults: .standard))
    let codeLanguageAPI = CodeLanguageAPI(clients: clients)
    CodeLanguages.shared.connect { await codeLanguageAPI.fetch() }

    return AppDependencies(
      clients: clients,
      session: sessionStore,
      imageLoader: .live(configuration: configuration),
      subscriptionStore: .live())
  }

  init(
    clients: APIClientFactory,
    session: SessionStore,
    imageLoader: ImageLoader,
    subscriptionStore: AppStoreSubscriptionStore,
    buddyAPI: (any BuddyAPIClient)? = nil,
    learnerSummaryAPI: (any LearnerSummaryAPIClient)? = nil,
    progressAPI: (any ProgressAPIClient)? = nil,
    tutorAPI: (any TutorAPIClient)? = nil
  ) {
    let cache = AppCache(session: session)
    self.cache = cache
    let moments = MissionMomentInbox()
    missionMoments = moments
    let baseMapStore = BaseMapStore(cache: cache, api: BaseMapAPI(clients: clients))
    self.baseMapStore = baseMapStore
    clients.baseMaps.connect { await baseMapStore.load($0) }
    jobPlansStore = JobPlansStore(api: JobPlansAPI(clients: clients), cache: cache)
    skillTests = SkillTestStore(clients: clients, cache: cache)
    peopleStore = PeopleStore(api: PeopleAPI(clients: clients), cache: cache)
    brandsStore = BrandsStore(
      api: BrandsAPI(clients: clients), language: currentCourseCatalogLanguage(), cache: cache,
      finishedLessons: FinishedCompanyLessons(defaults: .standard),
      leftLessons: LeftCompanyLessons(defaults: .standard))
    buddyStore = BuddyStore(api: buddyAPI ?? BuddyAPI(clients: clients), cache: cache)
    certificatesStore = CertificatesStore(api: CertificatesAPI(clients: clients), cache: cache)
    codeRuns = .live(api: CodeRunAPI(clients: clients), cache: cache)
    let completedLessonsStore = CompletedLessonsStore(
      api: CompletedLessonsAPI(clients: clients), cache: cache)
    self.completedLessonsStore = completedLessonsStore
    countryCatalogStore = CountryCatalogStore(clients: clients, cache: cache)
    courseCatalogStore = CourseCatalogStore(
      api: CourseCatalogAPI(clients: clients),
      language: currentCourseCatalogLanguage(),
      cache: cache)
    examStore = ExamStore(api: ExamAPI(clients: clients), cache: cache)
    explainStore = ExplainStore(clients: clients, cache: cache)
    let learnerSummaryStore = LearnerSummaryStore(
      api: learnerSummaryAPI ?? LearnerSummaryAPI(clients: clients, moments: moments),
      cache: cache)
    self.learnerSummaryStore = learnerSummaryStore
    let settingsStore = SettingsStore(
      api: SettingsAPI(clients: clients, moments: moments), cache: cache)
    self.settingsStore = settingsStore
    let studyAPI = StudyAPI(clients: clients, moments: moments)
    let learnStore = LearnStore(api: studyAPI, cache: cache)
    self.learnStore = learnStore
    onboardingMissionsStore = OnboardingMissionsStore(
      api: OnboardingMissionsAPI(clients: clients), cache: cache, home: learnStore)
    let studySessionStore = StudySessionStore(api: studyAPI, cache: cache, home: learnStore)
    self.studySessionStore = studySessionStore
    let savedLessonsStore = SavedLessonsStore(
      api: SavedLessonsAPI(clients: clients, moments: moments), cache: cache)
    self.savedLessonsStore = savedLessonsStore
    savedLessonsStore.showElsewhere = { completedLessonsStore.show(saved: $1, lessonId: $0) }
    lessonPlayer = LessonPlayerDependencies(
      api: LessonPlayerAPI(clients: clients), cache: cache,
      preferences: settingsStore.preferences,
      saveSounds: { await settingsStore.updatePreferences(.soundsEnabled($0)) },
      saveReadingScript: { await learnerSummaryStore.setReadingScript($0, language: $1) },
      blockFinished: { studySessionStore.finished($1) },
      runStarting: { savedLessonsStore.runStarting(lessonId: $0) },
      startStop: { await learnStore.start($0) })
    goalContentStore = GoalContentStore(api: GoalContentAPI(clients: clients), cache: cache)
    self.imageLoader = imageLoader
    mindMapsStore = MindMapsStore(api: MindMapsAPI(clients: clients), cache: cache)
    ownMindMapsStore = OwnMindMapsStore(
      api: OwnMindMapsAPI(clients: clients, moments: moments), cache: cache)
    onboardingStore = OnboardingStore(
      clients: clients, cache: cache, session: session, moments: moments)
    passkeysStore = PasskeysStore(api: PasskeysAPI(clients: clients), cache: cache)
    planStore = PlanStore(api: PlanAPI(clients: clients, moments: moments), cache: cache)
    practiceStore = PracticeStore(api: PracticeAPI(clients: clients), cache: cache)
    progressStore = ProgressStore(
      api: progressAPI ?? ProgressAPI(clients: clients),
      cache: cache)
    sessionStore = session
    studyRemindersStore = StudyRemindersStore(
      api: StudyRemindersAPI(clients: clients), cache: cache, push: PushNotifications.shared)
    messageLanguage = MessageLanguage(clients: clients, cache: cache)
    self.subscriptionStore = subscriptionStore
    tutorStore = TutorStore(
      api: tutorAPI ?? TutorAPI(clients: clients), cache: cache, moments: moments,
      onDecision: lessonPlayer.apply)
    voice = VoiceServices(clients: clients, cache: cache)
    readyLessonsStore = ReadyLessonsStore(api: ReadyLessonsAPI(clients: clients), cache: cache)
  }
}

extension View {
  /// The app's stores and services in the environment, as every window has them. Tests show a
  /// screen with them too.
  @MainActor
  func appDependencies(_ dependencies: AppDependencies) -> some View {
    let session = dependencies.sessionStore

    return
      self
      .environment(dependencies.baseMapStore)
      .environment(dependencies.skillTests)
      .environment(dependencies.peopleStore)
      .environment(dependencies.brandsStore)
      .environment(dependencies.buddyStore)
      .environment(dependencies.certificatesStore)
      .environment(dependencies.completedLessonsStore)
      .environment(dependencies.countryCatalogStore)
      .environment(dependencies.courseCatalogStore)
      .environment(dependencies.examStore)
      .environment(dependencies.explainStore)
      .environment(dependencies.goalContentStore)
      .environment(dependencies.jobPlansStore)
      .environment(dependencies.learnerSummaryStore)
      .environment(dependencies.mindMapsStore)
      .environment(dependencies.ownMindMapsStore)
      .environment(dependencies.passkeysStore)
      .environment(dependencies.planStore)
      .environment(dependencies.onboardingStore)
      .environment(dependencies.practiceStore)
      .environment(dependencies.progressStore)
      .environment(dependencies.savedLessonsStore)
      .environment(session)
      .environment(dependencies.messageLanguage)
      .environment(dependencies.settingsStore)
      .environment(dependencies.studyRemindersStore)
      .environment(PushNotifications.shared)
      .environment(dependencies.studySessionStore)
      .environment(dependencies.subscriptionStore)
      .environment(dependencies.learnStore)
      .environment(dependencies.tutorStore)
      .environment(dependencies.voice)
      .environment(dependencies.readyLessonsStore)
      .environment(dependencies.onboardingMissionsStore)
      .environment(dependencies.missionMoments)
      .environment(\.imageLoader, dependencies.imageLoader)
      .environment(\.lessonTutor, .buddy)
      .environment(
        \.lessonGuestStart, LessonGuestStart { [session] in await session.continueAsGuest() }
      )
      .environment(\.lessonPlayer, dependencies.lessonPlayer)
      .environment(\.lessonAudio, .voice(dependencies.voice))
      .environment(\.spokenAnswerRecording, .voice)
      .environment(\.activityRenderers, .app)
      .environment(\.codeRuns, dependencies.codeRuns)
      .environment(\.openURL, OpenURLAction(handler: LinkOpening.open))
  }
}
