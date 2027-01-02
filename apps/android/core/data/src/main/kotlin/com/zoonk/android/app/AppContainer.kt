package com.zoonk.android.app

import android.content.Context
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ProcessLifecycleOwner
import com.zoonk.android.app.shell.GoalSwitch
import com.zoonk.android.data.Analytics
import com.zoonk.android.data.AnalyticsSdk
import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.BuildConfig
import com.zoonk.android.data.ClientVersion
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DevicePasskeys
import com.zoonk.android.data.DeviceRestoreKeys
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.EncryptedSessionCredentials
import com.zoonk.android.data.LearnerSummaryStore
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.LiveGenerationSource
import com.zoonk.android.data.LiveLearningProfileApi
import com.zoonk.android.data.LiveSessionApi
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.Passkeys
import com.zoonk.android.data.PrivateImages
import com.zoonk.android.data.RestoreKeys
import com.zoonk.android.data.SessionApi
import com.zoonk.android.data.SessionCredentials
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.SessionStore
import com.zoonk.android.data.StoredSession
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.data.apiHttpClient
import com.zoonk.android.data.clearCredentialState
import com.zoonk.android.data.imageLoader
import com.zoonk.android.data.isAutomatedTestDevice
import com.zoonk.android.data.networkAvailable
import com.zoonk.android.data.perform
import com.zoonk.android.data.shownLanguage
import com.zoonk.android.data.shownLocale
import com.zoonk.android.feature.account.AccountStore
import com.zoonk.android.feature.account.LiveAccountApi
import com.zoonk.android.feature.account.LivePasskeyApi
import com.zoonk.android.feature.account.PasskeyStore
import com.zoonk.android.feature.account.PlayIntegrity
import com.zoonk.android.feature.activities.code.ActivityHints
import com.zoonk.android.feature.activities.code.CodeLanguageStore
import com.zoonk.android.feature.activities.code.CodeRuns
import com.zoonk.android.feature.activities.code.CodeSandbox
import com.zoonk.android.feature.activities.code.LiveActivityHints
import com.zoonk.android.feature.activities.code.LiveCodeLanguageApi
import com.zoonk.android.feature.activities.code.LiveCodeRuns
import com.zoonk.android.feature.audio.ExoAudioOutput
import com.zoonk.android.feature.audio.LiveSpokenTakeApi
import com.zoonk.android.feature.audio.Sounds
import com.zoonk.android.feature.audio.SpeechClip
import com.zoonk.android.feature.audio.SpeechPlayer
import com.zoonk.android.feature.audio.SpeechState
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.VoiceFiles
import com.zoonk.android.feature.brands.BrandsStore
import com.zoonk.android.feature.brands.FinishedLessons
import com.zoonk.android.feature.brands.JobPlansStore
import com.zoonk.android.feature.brands.LeftLessons
import com.zoonk.android.feature.brands.LiveBrandsApi
import com.zoonk.android.feature.brands.LiveJobPlansApi
import com.zoonk.android.feature.buddy.BuddyStore
import com.zoonk.android.feature.buddy.SavedBuddy
import com.zoonk.android.feature.catalog.CatalogStore
import com.zoonk.android.feature.catalog.LiveCatalogApi
import com.zoonk.android.feature.catalog.LiveReadyLessonApi
import com.zoonk.android.feature.catalog.ReadyLessonStore
import com.zoonk.android.feature.ceremonies.MilestoneViews
import com.zoonk.android.feature.certificates.CertificateFiles
import com.zoonk.android.feature.certificates.CertificateStore
import com.zoonk.android.feature.certificates.CertificatesApi
import com.zoonk.android.feature.certificates.LiveCertificatesApi
import com.zoonk.android.feature.challenge.ChallengeStore
import com.zoonk.android.feature.challenge.LiveChallengeApi
import com.zoonk.android.feature.checkpoint.CheckpointStore
import com.zoonk.android.feature.checkpoint.LiveCheckpointApi
import com.zoonk.android.feature.collection.CollectionStore
import com.zoonk.android.feature.collection.LiveCollectionApi
import com.zoonk.android.feature.completedlessons.CompletedLessonsStore
import com.zoonk.android.feature.completedlessons.LiveCompletedLessonsApi
import com.zoonk.android.feature.conversation.ConversationStore
import com.zoonk.android.feature.conversation.LiveConversationApi
import com.zoonk.android.feature.country.CountryStore
import com.zoonk.android.feature.country.LiveCountryApi
import com.zoonk.android.feature.essay.EssayStore
import com.zoonk.android.feature.essay.LiveEssayApi
import com.zoonk.android.feature.exam.ExamStore
import com.zoonk.android.feature.exam.LiveExamApi
import com.zoonk.android.feature.explain.ExplainStore
import com.zoonk.android.feature.explain.LiveExplainApi
import com.zoonk.android.feature.feedback.FeedbackSender
import com.zoonk.android.feature.feedback.LiveFeedbackApi
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.focustest.LiveFocusTestApi
import com.zoonk.android.feature.goalcontent.GoalContentStore
import com.zoonk.android.feature.goalcontent.LiveGoalContentApi
import com.zoonk.android.feature.home.LearnStore
import com.zoonk.android.feature.home.LiveLearnApi
import com.zoonk.android.feature.language.AlphabetStore
import com.zoonk.android.feature.language.LanguageProgressStore
import com.zoonk.android.feature.language.LanguageUnitStore
import com.zoonk.android.feature.language.LiveAlphabetApi
import com.zoonk.android.feature.language.LiveLanguageUnitApi
import com.zoonk.android.feature.language.LiveReadingScriptApi
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.livecall.LiveCallTransports
import com.zoonk.android.feature.livecall.WebRtcLiveCallTransport
import com.zoonk.android.feature.maps.BaseMapStore
import com.zoonk.android.feature.memory.LiveMemoryApi
import com.zoonk.android.feature.memory.MemoryStore
import com.zoonk.android.feature.mindmaps.LiveMindMapApi
import com.zoonk.android.feature.mindmaps.LiveOwnMindMapApi
import com.zoonk.android.feature.mindmaps.MindMapStore
import com.zoonk.android.feature.mindmaps.OwnMindMapStore
import com.zoonk.android.feature.missions.LiveOnboardingMissionApi
import com.zoonk.android.feature.missions.MissionMoments
import com.zoonk.android.feature.missions.OnboardingMissionStore
import com.zoonk.android.feature.mistakes.LiveMistakesApi
import com.zoonk.android.feature.mistakes.LiveNotebookApi
import com.zoonk.android.feature.mistakes.MistakesNotebookStore
import com.zoonk.android.feature.mistakes.MistakesStore
import com.zoonk.android.feature.mock.LiveMockApi
import com.zoonk.android.feature.mock.MockStore
import com.zoonk.android.feature.mock.chooser.LiveMockStartApi
import com.zoonk.android.feature.mock.chooser.MockStarter
import com.zoonk.android.feature.mock.runner.LiveMockRunApi
import com.zoonk.android.feature.mock.runner.MockRunStore
import com.zoonk.android.feature.newsletter.LiveNewsletterApi
import com.zoonk.android.feature.newsletter.NewsletterStore
import com.zoonk.android.feature.onboarding.FileHeldTexts
import com.zoonk.android.feature.onboarding.LiveOnboardingApi
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.people.LiveOwnPageApi
import com.zoonk.android.feature.people.LivePersonApi
import com.zoonk.android.feature.people.OwnPageStore
import com.zoonk.android.feature.people.PeopleStore
import com.zoonk.android.feature.player.LessonPlayerStore
import com.zoonk.android.feature.player.LiveLessonPlayerApi
import com.zoonk.android.feature.player.TodayChoices
import com.zoonk.android.feature.practice.block.LiveQuestionBlockApi
import com.zoonk.android.feature.practice.block.QuestionBlockStore
import com.zoonk.android.feature.profile.LiveProfileQuestionsApi
import com.zoonk.android.feature.profile.ProfileQuestionsStore
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.feature.pronunciation.LivePronunciationApi
import com.zoonk.android.feature.pronunciation.PronunciationStore
import com.zoonk.android.feature.rating.RatingRequests
import com.zoonk.android.feature.recap.RecapStore
import com.zoonk.android.feature.reminders.FirebasePush
import com.zoonk.android.feature.reminders.LiveStudyReminderApi
import com.zoonk.android.feature.reminders.MessageLanguage
import com.zoonk.android.feature.reminders.StudyReminderStore
import com.zoonk.android.feature.savedlessons.LiveSavedLessonsApi
import com.zoonk.android.feature.savedlessons.SavedLessonsStore
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.LiveGoalStopApi
import com.zoonk.android.feature.skilltest.LiveSkillTestApi
import com.zoonk.android.feature.skilltest.SkillTestStore
import com.zoonk.android.feature.speaking.LiveSpeakingApi
import com.zoonk.android.feature.speaking.SpeakingStore
import com.zoonk.android.feature.stages.LivePlanApi
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.stats.LiveStatsApi
import com.zoonk.android.feature.stats.StatsStore
import com.zoonk.android.feature.subscription.GooglePlayBilling
import com.zoonk.android.feature.subscription.LiveSubscriptionApi
import com.zoonk.android.feature.subscription.NoPlayBilling
import com.zoonk.android.feature.subscription.SubscriptionStore
import com.zoonk.android.feature.testout.LiveTestOutApi
import com.zoonk.android.feature.testout.TestOutStore
import com.zoonk.android.feature.tutor.LiveTutorApi
import com.zoonk.android.feature.tutor.TutorStore
import com.zoonk.android.feature.update.AppUpdates
import com.zoonk.android.feature.update.PlayUpdates
import com.zoonk.android.feature.update.StoreUpdates
import com.zoonk.android.navigation.LearnerAccess
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MeResponse
import com.zoonk.api.models.SpeechClipRequest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.filter
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import java.io.File
import java.util.UUID

class AppContainer private constructor(
    context: Context,
    apiBaseUrl: String,
    credentials: SessionCredentials,
    preview: Preview?,
    analyticsSdk: AnalyticsSdk?,
) {
    constructor(context: Context, apiBaseUrl: String, analyticsSdk: AnalyticsSdk?) : this(
        context,
        apiBaseUrl,
        EncryptedSessionCredentials(context),
        preview = null,
        analyticsSdk = analyticsSdk,
    )

    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    val snackbars = AppSnackbars()
    val updates =
        AppUpdates(
            context.getSharedPreferences(AppUpdates.FILE, Context.MODE_PRIVATE),
            BuildConfig.VERSION_NAME,
            store = if (preview == null) PlayUpdates(context) else StoreUpdates { null },
            scope = scope,
        )
    private val apiRoot = "$apiBaseUrl/v1/".toHttpUrl()
    val api =
        ApiClients(
            apiRoot,
            apiHttpClient(automatedTest = context.isAutomatedTestDevice()) {
                buildTypeSetup()
                addNetworkInterceptor(ClientVersion(apiRoot, BuildConfig.API_CLIENT.ifEmpty { null }, updates::answered))
            },
        )
    val images = PrivateImages(api.baseUrl, imageLoader(context, api.http))
    val drafts = DraftStore(File(context.filesDir, "drafts"), scope)
    val networkAvailable = networkAvailable(context)
    private val integrity =
        BuildConfig.PLAY_INTEGRITY_CLOUD_PROJECT_NUMBER
            .toLongOrNull()
            ?.takeIf { preview == null }
            ?.let { PlayIntegrity(context, it, scope) }
    val sessions: SessionStore =
        SessionStore(
            api = preview?.sessionApi ?: LiveSessionApi(api, integrity),
            appleClientId = BuildConfig.APPLE_CLIENT_ID,
            appleReflectorUrl = api.baseUrl.resolve("/auth/apple/android").toString(),
            credentials = credentials,
            drafts = drafts,
            onChange = { previous, _ ->
                cache.followSession()
                previous?.let {
                    images.forget(it)
                    scope.launch { images.clearSaved() }
                    voiceFiles.forget(it)
                }
            },
            clearCredentialState = { clearCredentialState(context) },
            restoreKeys = if (preview == null) DeviceRestoreKeys(context) else RestoreKeys.None,
        )
    val cache = AppCache(sessions, scope)

    /** Base-map drawings, loaded with each lesson, block, mock or test that names one. */
    val baseMaps = BaseMapStore(cache, api)

    val writingWaits = WritingWaits { kind, scope -> ContentWritingWait(kind, scope, sessions) { LiveGenerationSource(api, it) } }
    private val isForeground =
        if (preview == null) {
            ProcessLifecycleOwner
                .get()
                .lifecycle.currentStateFlow
                .map { it.isAtLeast(Lifecycle.State.STARTED) }
        } else {
            flowOf(false)
        }
    private val timeZone = {
        java.util.TimeZone
            .getDefault()
            .id
    }
    val learnerSummary =
        LearnerSummaryStore(
            api = { session -> perform { api.clients(session).account.getCurrentUserSummary(timeZone = timeZone()) }.summary },
            cache = cache,
            scope = scope,
            isForeground = isForeground,
        )
    val savedBuddy =
        SavedBuddy(
            context.getSharedPreferences(SavedBuddy.FILE, Context.MODE_PRIVATE),
            sessions.state,
            learnerSummary.summary.state,
            scope,
        )
    val learningProfile = LearningProfileStore(LiveLearningProfileApi(api), cache)
    val push = FirebasePush(context, scope)
    val reminders =
        StudyReminderStore(LiveStudyReminderApi(api), cache, push, sessions, drafts) {
            context.resources.configuration
                .shownLocale()
                .language
        }
    val newsletter =
        NewsletterStore(LiveNewsletterApi(api), cache) {
            context.resources.configuration
                .shownLocale()
                .language
        }
    private val messageLanguage =
        MessageLanguage(api, cache, context.getSharedPreferences(MessageLanguage.FILE, Context.MODE_PRIVATE))
    val analytics =
        Analytics(
            sdk = analyticsSdk,
            session = sessions.state,
            summary = learnerSummary.summary.state,
            profile = learningProfile.profile.state,
            language = context.shownLanguage(),
            scope = scope,
        )

    val missionMoments = MissionMoments()
    val ratings = RatingRequests(context.getSharedPreferences(RatingRequests.FILE, Context.MODE_PRIVATE), BuildConfig.VERSION_NAME)
    val plans = PlanStore(LivePlanApi(api, missionMoments), cache, learnerSummary.summary)
    val goalContent = GoalContentStore(LiveGoalContentApi(api), cache, timeZone)
    val mindMaps = MindMapStore(LiveMindMapApi(api, images), cache)
    val ownMindMaps = OwnMindMapStore(LiveOwnMindMapApi(api), cache)

    val account = AccountStore(LiveAccountApi(api), sessions, cache)
    val passkeys = PasskeyStore(LivePasskeyApi(api), if (preview == null) DevicePasskeys(context) else Passkeys.None, sessions, cache)
    val memory = MemoryStore(LiveMemoryApi(api), cache)
    val profileQuestions = ProfileQuestionsStore(LiveProfileQuestionsApi(api), cache)
    val sayings = SayingsStore(api, cache)
    val feedback = FeedbackSender(LiveFeedbackApi(api), sessions)
    val subscriptions =
        SubscriptionStore(
            api = LiveSubscriptionApi(api),
            // Previews make no requests, Play's included.
            billing = if (preview == null) GooglePlayBilling(context) else NoPlayBilling,
            sessions = sessions,
            cache = cache,
            scope = scope,
            isForeground = isForeground,
        )

    val lessonPlayer = LessonPlayerStore(LiveLessonPlayerApi(api, baseMaps), cache)
    val tutor =
        TutorStore(
            LiveTutorApi(api, missionMoments),
            cache,
            sessions,
            memory::undo,
            plans::setRegion,
            plans::setContentCountry,
            learningProfile::setHomeCountry,
            lessonPlayer,
            plans::decideChange,
        )

    val voiceFiles = VoiceFiles(File(context.cacheDir, "voice-clips"), api.http, images::isPrivate, sessions)
    val speech =
        SpeechPlayer(
            clips = { session, language, spoken ->
                val request = SpeechClipRequest(language, spoken.text.orEmpty(), spoken.personal, spoken.romanization)
                val response = perform { api.clients(session).language.requestSpeechClip(request) }
                SpeechClip(url = response.url.toString(), checking = response.checking)
            },
            files = voiceFiles,
            output = ExoAudioOutput(context),
            sessions = sessions,
            scope = scope,
        )
    val sounds = Sounds(context, isTalking = { speech.playback.value?.state in listOf(SpeechState.Loading, SpeechState.Playing) })

    val todayChoices = TodayChoices(drafts)
    val explain = ExplainStore(LiveExplainApi(api, baseMaps), cache)

    val codeSandbox = CodeSandbox(context, scope)
    val codeRuns: CodeRuns = LiveCodeRuns(api, cache)
    val activityHints: ActivityHints = LiveActivityHints(api, cache)

    val home = LearnStore(LiveLearnApi(api), cache, scope, timeZone)
    val onboardingMissions = OnboardingMissionStore(LiveOnboardingMissionApi(api), cache, home)
    val goalStops = GoalStopStore(LiveGoalStopApi(api), cache, home, timeZone)
    val recap =
        RecapStore(
            api = { session, goalId, day, timeZone ->
                perform {
                    api.clients(session).milestones.getCurrentUserWeeklyRecap(goalId = goalId, timeZone = timeZone, weekStart = day)
                }
            },
            cache = cache,
            timeZone = timeZone,
        )
    val goalSwitch = GoalSwitch(ready = sessions::restore, makeActive = learningProfile::setActiveGoal)

    /** Makes [goalId] the active goal, and the summary and Learn follow it. Null while another switch saves. */
    suspend fun switchGoal(goalId: UUID): Boolean? =
        cache.save { goalSwitch.select(goalId, listOf(learnerSummary.summary, home.learn), home::shows) }

    val milestoneViews = MilestoneViews(api, cache)
    val certificates = CertificateStore(preview?.certificatesApi ?: LiveCertificatesApi(api), cache)
    val certificateFiles = CertificateFiles(File(context.cacheDir, "certificates"), api.http)

    val pronunciation = PronunciationStore(LivePronunciationApi(api), cache, timeZone)

    /** "I said it right" on a wrong spoken verdict, wherever a take is graded. */
    val spokenTakes = SpokenTakes(LiveSpokenTakeApi(api), cache)

    val conversations = ConversationStore(LiveConversationApi(api), cache, writingWaits)
    val speaking = SpeakingStore(LiveSpeakingApi(api), cache)
    val languageUnits = LanguageUnitStore(LiveLanguageUnitApi(api), cache)
    val languageProgress = LanguageProgressStore(api, cache)
    val alphabet = AlphabetStore(LiveAlphabetApi(api), cache)
    val readingScripts = ReadingScriptStore(LiveReadingScriptApi(api), cache, learnerSummary.summary)
    val callTransports =
        LiveCallTransports { microphone, signals -> WebRtcLiveCallTransport(context, microphone, signals) }

    val onboarding =
        OnboardingStore(
            api = LiveOnboardingApi(api, baseMaps, missionMoments),
            cache = cache,
            sessions = sessions,
            allowance = subscriptions.allowance,
            deviceDrafts = drafts,
            missionMoments = missionMoments,
            heldTexts = FileHeldTexts(File(context.noBackupFilesDir, "held-texts"), scope),
            startGuest = account::startAsGuest,
        )

    val brands = BrandsStore(LiveBrandsApi(api), cache)
    val finishedLessons = FinishedLessons(context.getSharedPreferences(FinishedLessons.FILE, Context.MODE_PRIVATE))
    val leftLessons = LeftLessons(context.getSharedPreferences(LeftLessons.FILE, Context.MODE_PRIVATE))
    val people = PeopleStore(LivePersonApi(api), cache, sessions)
    val ownPage = OwnPageStore(LiveOwnPageApi(api), cache)
    val jobPlans = JobPlansStore(LiveJobPlansApi(api), cache)

    val questionBlocks = QuestionBlockStore(LiveQuestionBlockApi(api, baseMaps), cache, timeZone)
    val mistakes = MistakesStore(LiveMistakesApi(api, baseMaps), cache, timeZone)
    val mistakesNotebook = MistakesNotebookStore(LiveNotebookApi(api, baseMaps), cache, timeZone)
    val completedLessons = CompletedLessonsStore(LiveCompletedLessonsApi(api), cache)
    val savedLessons = SavedLessonsStore(LiveSavedLessonsApi(api, missionMoments), cache, completedLessons)
    val checkpoints = CheckpointStore(LiveCheckpointApi(api, baseMaps), cache, timeZone)
    val challenges = ChallengeStore(LiveChallengeApi(api), cache, timeZone)
    val testOuts = TestOutStore(LiveTestOutApi(api, baseMaps), cache, timeZone)
    val skillTests = SkillTestStore(LiveSkillTestApi(api, baseMaps), cache)
    val focusTests = FocusTestStore(LiveFocusTestApi(api), cache)
    val essays = EssayStore(LiveEssayApi(api), cache, drafts, timeZone)

    val buddy = BuddyStore(api, cache, timeZone, learnerSummary.summary, scope, isForeground)
    val collection = CollectionStore(LiveCollectionApi(api), cache, learningProfile::setBuddyGlasses)

    /** Who the shell shows screens to, which its gates read. */
    val learnerAccess: StateFlow<LearnerAccess> =
        preview?.access?.let(::MutableStateFlow)
            ?: combine(sessions.state, learnerSummary.summary.state, ::learnerAccess)
                .stateIn(scope, SharingStarted.Eagerly, LearnerAccess.Restoring)

    fun retrySessionRestore() {
        scope.launch {
            sessions.retryRestore()
            if (sessions.state.value is SessionState.SignedIn && learnerSummary.summary.state.value is LoadState.Failed) {
                learnerSummary.summary.load()
            }
        }
    }

    val catalog = CatalogStore(LiveCatalogApi(api), cache)
    val readyLessons = ReadyLessonStore(LiveReadyLessonApi(api), cache)
    val countries = CountryStore(LiveCountryApi(api), cache)
    val codeLanguages = CodeLanguageStore(LiveCodeLanguageApi(api), cache, scope)
    val stats = StatsStore(LiveStatsApi(api), cache)

    val exams = ExamStore(LiveExamApi(api), cache, timeZone)
    val mocks = MockStore(LiveMockApi(api), cache)
    val mockStarter = MockStarter(LiveMockStartApi(api), cache, mocks)
    val mockRuns = MockRunStore(LiveMockRunApi(api, baseMaps, File(context.cacheDir, "mock-exports")), cache, drafts, timeZone)

    init {
        scope.launch {
            sessions.restore()
            lessonPlayer.places.reconnect(drafts, networkAvailable)
            reminders.reconcile()
        }
        scope.launch { sessions.keepRestoreKeys() }
        scope.launch { merge(sessions.state, isForeground, networkAvailable).conflate().collect { reminders.finishPush() } }
        scope.launch { isForeground.collect { if (!it) updates.left() } }
        scope.launch {
            isForeground.distinctUntilChanged().filter { it }.collectLatest {
                if (sessions.readAccountAgain()) cache.invalidate(setOf(DataDomain.OwnPage, DataDomain.UserSession))
            }
        }
        scope.launch {
            isForeground
                .filter { it }
                .map { timeZone() }
                .distinctUntilChanged()
                .drop(1)
                .collect {
                    home.learn.invalidate()
                    learnerSummary.summary.invalidate()
                    buddy.status.invalidate()
                }
        }
        scope.launch {
            combine(sessions.state, context.shownLanguage(), isForeground) { session, language, foreground ->
                (session as? SessionState.SignedIn)?.session?.takeIf { foreground } to language
            }.distinctUntilChanged()
                .collect { (session, language) -> if (session != null) messageLanguage.follow(session, language) }
        }
        scope.launch { cache.followLanguage(context.shownLanguage()) }
        if (preview == null) codeLanguages.refresh()
    }

    private data class Preview(
        val access: LearnerAccess?,
        val sessionApi: SessionApi?,
        val certificatesApi: CertificatesApi?,
    )

    companion object {
        /**
         * For previews and shell tests: no requests; screens open as for [access]. With [account], the frame shows
         * that learner signed in once `sessions.restore()` runs; without, no session is stored.
         */
        fun preview(
            context: Context,
            access: LearnerAccess? = LearnerAccess.SignedIn,
            account: MeResponse? = null,
            sessionApi: SessionApi? = null,
            certificatesApi: CertificatesApi? = null,
        ) = AppContainer(
            context,
            apiBaseUrl = PREVIEW_API_BASE_URL,
            account?.let(::PreviewCredentials) ?: NoStoredSession,
            preview = Preview(access, sessionApi ?: account?.let(::PreviewSessionApi), certificatesApi),
            analyticsSdk = null,
        )

        private const val PREVIEW_API_BASE_URL = "http://localhost:4000"
    }
}

internal fun learnerAccess(
    session: SessionState,
    summary: LoadState<LearnerSummary>,
): LearnerAccess =
    when (session) {
        // Gated screens wait while the stored session can't be checked, as while it's restored.
        SessionState.Restoring -> {
            LearnerAccess.Restoring
        }

        SessionState.Unavailable -> {
            LearnerAccess.Unavailable
        }

        is SessionState.SignedOut -> {
            if (session.sessionEnded) LearnerAccess.SessionEnded else LearnerAccess.Visitor
        }

        is SessionState.SignedIn -> {
            if (summary is LoadState.Loaded) {
                LearnerAccess.Learner(
                    hasFollowedGoal = summary.value.goals.any(LearnerSummaryGoal::isFollowed),
                )
            } else {
                LearnerAccess.SignedIn
            }
        }
    }

/** Main's sidebar follows every goal but quick explanations, until archived. */
private val LearnerSummaryGoal.isFollowed: Boolean
    get() = kind != LearnerSummaryGoal.Kind.EXPLAIN && status != LearnerSummaryGoal.Status.ARCHIVED

/** A preview's stored session for [account], read once at restore. */
private class PreviewCredentials(
    private val account: MeResponse,
) : SessionCredentials by NoStoredSession {
    override suspend fun read() = StoredSession(AuthenticatedSession(account.user.id.toString(), "preview", "preview"))
}

/** A preview's sign-in answers: [account] for its own session, and nothing else reaches a server. */
private class PreviewSessionApi(
    private val account: MeResponse,
) : SessionApi {
    override suspend fun currentUser(token: String) = account

    override suspend fun revoke(token: String) = Unit

    override suspend fun apple(
        request: com.zoonk.api.models.AppleSessionRequest,
        guest: AuthenticatedSession?,
    ): String = throw ApiException(ApiError.Unavailable)

    override suspend fun challenge(): String = throw ApiException(ApiError.Unavailable)

    override suspend fun registerRestoreKey(
        session: AuthenticatedSession,
        registrationResponseJson: String,
    ) = throw ApiException(ApiError.Unavailable)

    override suspend fun restoreKeySession(authenticationResponseJson: String) = throw ApiException(ApiError.Unavailable)
}

private object NoStoredSession : SessionCredentials {
    override suspend fun read(): StoredSession? = null

    override suspend fun write(session: StoredSession?) = Unit

    override suspend fun pendingApple(): com.zoonk.android.data.PendingAppleSignIn? = null

    override suspend fun writePendingApple(pending: com.zoonk.android.data.PendingAppleSignIn?) = Unit

    override suspend fun restoreChecked() = true

    override suspend fun markRestoreChecked() = Unit

    override suspend fun lastLogin(): com.zoonk.android.data.LoginMethod? = null

    override suspend fun writeLastLogin(method: com.zoonk.android.data.LoginMethod?) = Unit
}
