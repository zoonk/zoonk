package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.GenerationEvent
import com.zoonk.android.data.GenerationSource
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.Generation
import com.zoonk.api.models.Goal
import com.zoonk.api.models.GoalCreateInput
import com.zoonk.api.models.GoalCreateResponse
import com.zoonk.api.models.GoalGenerationRun
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestAnswerInput
import com.zoonk.api.models.LanguageLevelTestGeneration
import com.zoonk.api.models.LanguageLevelTestOut
import com.zoonk.api.models.LanguageLevelTestOutAnswerInput
import com.zoonk.api.models.LanguageLevelTestResult
import com.zoonk.api.models.MaterialQuestionAnswer
import com.zoonk.api.models.MaterialQuestionInput
import com.zoonk.api.models.Onboarding
import com.zoonk.api.models.OnboardingAnswerInput
import com.zoonk.api.models.OnboardingDraft
import com.zoonk.api.models.OnboardingDraftEdit
import com.zoonk.api.models.OnboardingDraftSource
import com.zoonk.api.models.OnboardingResume
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAnswerInput
import com.zoonk.api.models.PlacementAnswerResult
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkStartInput
import com.zoonk.api.models.PlanTimeAdvice
import com.zoonk.api.models.PlanTimeAdviceInput
import com.zoonk.api.models.PlanTimeToCover
import com.zoonk.api.models.PlanTimeToCoverInput
import com.zoonk.api.models.PlanTimeToCoverSuggested
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.StartLanguageLevelTestOutInput
import com.zoonk.api.models.TodayUploadRequest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.datetime.LocalDate
import kotlinx.serialization.json.JsonObject
import java.util.UUID

const val DRAFT_ID = "6f9d2c1e-3b4a-4c5d-8e6f-7a8b9c0d1e2f"
const val GOAL_ID = "1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d"

fun draftSource(
    title: String,
    readStatus: SourceReadStatus = SourceReadStatus.READABLE,
    id: UUID = UUID.randomUUID(),
) = OnboardingDraftSource(id = id, readStatus = readStatus, title = title)

fun understoodDraft(
    prompt: String = "pass the bar exam",
    understanding: String = goalsUnderstanding(),
    activeGoalsLeft: Int? = null,
): OnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":$activeGoalsLeft,"generationId":null,"goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"$prompt","sources":[],"status":"understood","timeZone":"UTC","understanding":$understanding}""",
    )

fun failedDraft(): OnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":null,"generationId":null,"goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"pass the bar exam","sources":[],"status":"failed","timeZone":"UTC","understanding":null}""",
    )

fun readingDraft(prompt: String = "pass the bar exam"): OnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":null,"generationId":"run-1","goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"$prompt","sources":[],"status":"understanding","timeZone":"UTC","understanding":null}""",
    )

fun goalsUnderstanding(
    title: String = "Pass the bar exam",
    details: String = """{"onboardingId":"$DRAFT_ID"}""",
    examDates: String = "[]",
    targetDate: String? = null,
    contentCountry: String = "null",
) = """
    {"status":"goals","schedule":{"dailyMinutes":15,"studyDays":null,"studyTime":null,"studyTimeNote":null},
     "goals":[{"cutoff":null,"examDates":$examDates,"contentCountry":$contentCountry,"subjectIsDiscipline":false,
       "draft":{"kind":"exam","language":"en","prompt":"pass the bar exam","title":"$title","displayName":"$title","details":$details${targetDate?.let {
    ""","targetDate":"$it""""
} ?: ""}}}]}
    """.trimIndent()

internal fun goalCreated(): GoalCreateResponse =
    ApiJson.decodeFromString(
        """
        {"generations":[],"refused":[],"research":[],"goals":[{"createdAt":"2026-10-28T12:00:00Z","dailyMinutes":15,"details":{},
         "examBlueprintId":null,"id":"$GOAL_ID","isActive":true,"kind":"exam","language":"en","plan":null,"primaryCourseId":null,
         "prompt":"pass the bar exam","status":"active","studyDays":[],"studyTime":null,"targetDate":null,"targetLanguage":null,
         "targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"timezone":null,"title":"Pass the bar exam","displayName":"Bar exam"}]}
        """.trimIndent(),
    )

const val UPLOAD_ID = "8c1d2e3f-4a5b-4c6d-9e7f-8a9b0c1d2e3f"

/** With [unreadable], the ask came back because nothing could be read in the upload of that title. */
fun uploadAskOf(unreadable: String? = null): TodayUploadRequest =
    ApiJson.decodeFromString(
        """
        {"examDocument":"notice","goalId":"$GOAL_ID","goalKind":"exam","language":"pt","reason":"noOfficialSource",
         "unreadableUpload":${unreadable?.let { """{"title":"$it"}""" } ?: "null"}}
        """.trimIndent(),
    )

const val EXAM_GOAL_ID = "2b3c4d5e-6f7a-4b8c-9d0e-1f2a3b4c5d6e"

fun AppCache.noAllowance() = resource<AllowanceResponse>(Audience.SignedIn) { null }

fun setupView(
    steps: List<String>,
    goalId: String = GOAL_ID,
    kind: String = "learn",
    details: String = """{"answered":[]}""",
    targetDate: String? = null,
    targetLanguage: String? = null,
    examChoices: String = "[]",
    planReady: Boolean = true,
    startsOnRecommended: Boolean = false,
    firstLesson: String = "null",
    warmUp: String = "null",
    planRevealed: Boolean = false,
    bookedExam: Boolean = false,
    languageAim: String = if (kind == "language") languageAimOf(targetLanguage = targetLanguage) else "null",
    placement: String = "null",
    decidesWhatFollows: List<String> = emptyList(),
): Onboarding =
    ApiJson.decodeFromString(
        """
        {"bookedExam":$bookedExam,"decidesWhatFollows":[${decidesWhatFollows.joinToString(
            ",",
        ) {
            "\"$it\""
        }}],"contentCountry":{"defaultCountry":{"code":"US","name":"United States"},"suggested":[]},"dateProblem":null,"examChoices":$examChoices,"examDays":null,"examSubjects":[],"followUps":[],"generationId":null,"goalIds":["$goalId"],
         "warmUp":$warmUp,"placement":$placement,"languageAim":$languageAim,"firstLesson":$firstLesson,"planRevealed":$planRevealed,"libraryCourse":null,"profile":{"memoryEnabled":true,"questions":[]},"planReadiness":{"readingNotice":false,"ready":$planReady},"quickTestMinutes":2,"recommendedMinutes":30,"startsOnRecommended":$startsOnRecommended,"steps":[${steps.joinToString(
            ",",
        ) { "\"$it\"" }}],
         "timeChoices":[${DAILY_TIMES.joinToString(",") { "{\"minutes\":$it,\"split\":null}" }}],
         "goal":{"createdAt":"2026-10-28T12:00:00Z","dailyMinutes":30,"details":$details,"examBlueprintId":null,"id":"$goalId",
          "isActive":true,"kind":"$kind","language":"en","plan":null,"primaryCourseId":null,"prompt":"learn statistics","status":"active",
          "studyDays":[],"studyTime":null,"targetDate":${targetDate?.let {
            "\"$it\""
        } ?: "null"},"targetLanguage":${targetLanguage?.let {
            "\"$it\""
        } ?: "null"},"targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"timezone":null,"title":"Learn statistics","displayName":"Statistics"}}
        """.trimIndent(),
    )

private fun planLinkOf(): PlanLink =
    ApiJson.decodeFromString(
        """
        {"dailyTimes":$DAILY_TIMES,"owner":null,
         "outline":{"goalKind":"exam","hours":40.5,"language":"en","skillCount":24,"targetLanguage":null,
          "subject":{"title":"Bar exam","description":"Pass the state bar on the first try."},
          "phases":[{"hours":20.0,"milestone":"Every subject once","name":"Building the base"},
                    {"hours":0.0,"milestone":null,"name":""}]}}
        """.trimIndent(),
    )

class FakeOnboardingApi : OnboardingApi {
    var understood: (String) -> OnboardingDraft = { understoodDraft(prompt = it) }
    var draft: OnboardingDraft = understoodDraft()
    var refusal: ApiException? = null
    var events: Flow<GenerationEvent> = flowOf()
    val generationSessions = mutableListOf<AuthenticatedSession?>()
    val understandCalls = mutableListOf<GoalUnderstandingInput>()
    val revisions = mutableListOf<OnboardingDraftEdit>()
    val drafts = mutableListOf<String>()
    val created = mutableListOf<GoalCreateInput>()
    val fromPlans = mutableListOf<Pair<String, PlanLinkStartInput>>()
    val sessions = mutableListOf<AuthenticatedSession>()

    override suspend fun understand(
        session: AuthenticatedSession,
        input: GoalUnderstandingInput,
    ): OnboardingDraft {
        sessions += session
        understandCalls += input
        refusal?.let { throw it }
        return understood(input.goal)
    }

    override suspend fun draft(
        session: AuthenticatedSession,
        id: String,
    ): OnboardingDraft {
        drafts += id
        draftGate?.await()
        draftFailure?.let { throw it }
        return draft
    }

    /** Holds each draft read until it completes; [draftFailure] fails them. */
    var draftGate: CompletableDeferred<Unit>? = null
    var draftFailure: ApiException? = null

    var resume = OnboardingResume(resume = null)

    override suspend fun resume(session: AuthenticatedSession) = resume

    var readsAgain = 0
    var readAgainGate: CompletableDeferred<Unit>? = null

    override suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ): OnboardingDraft {
        readsAgain++
        readAgainGate?.await()
        return draft
    }

    override suspend fun revise(
        session: AuthenticatedSession,
        id: String,
        edit: OnboardingDraftEdit,
    ): OnboardingDraft {
        revisions += edit
        return draft
    }

    override suspend fun createGoals(
        session: AuthenticatedSession,
        input: GoalCreateInput,
    ): GoalCreateResponse {
        created += input
        createGate?.await()
        refusal?.let { throw it }
        return goalCreated()
    }

    /** Holds goal creation until it completes. */
    var createGate: CompletableDeferred<Unit>? = null

    override suspend fun planLink(
        session: AuthenticatedSession?,
        planId: String,
    ): PlanLink = planLinkOf()

    val courseStarts = mutableListOf<Pair<String, JsonObject>>()

    /** Holds a course's start until it completes. */
    var courseStartGate: CompletableDeferred<Unit>? = null

    override suspend fun startCourse(
        session: AuthenticatedSession,
        courseId: String,
        body: JsonObject,
    ): Goal {
        courseStarts += courseId to body
        courseStartGate?.await()
        refusal?.let { throw it }
        return goalCreated().goals.single()
    }

    override suspend fun createFromPlanLink(
        session: AuthenticatedSession,
        planId: String,
        input: PlanLinkStartInput,
    ): Goal {
        fromPlans += planId to input
        refusal?.let { throw it }
        return goalCreated().goals.single()
    }

    override suspend fun joinWaitlist(
        session: AuthenticatedSession,
        instrument: String,
        language: String,
    ) = Unit

    var setup: (String) -> Onboarding = { throw ApiException(ApiError.NotFound) }
    val answers = mutableListOf<Pair<String, OnboardingAnswerInput>>()
    var reply: (String, OnboardingAnswerInput) -> Onboarding = { goalId, _ -> setup(goalId) }

    /** Holds every answer until it completes. */
    var answerGate: CompletableDeferred<Unit>? = null

    override suspend fun onboarding(
        session: AuthenticatedSession,
        goalId: String,
    ) = setup(goalId)

    override suspend fun answer(
        session: AuthenticatedSession,
        goalId: String,
        input: OnboardingAnswerInput,
    ): Onboarding {
        answers += goalId to input
        answerGate?.await()
        refusal?.let { throw it }
        return reply(goalId, input)
    }

    var generationId: (String) -> String? = { null }
    val generationReads = mutableListOf<String>()

    var revealDay: (String) -> com.zoonk.api.models.PlanRevealToday = { throw ApiException(ApiError.NotFound) }

    override suspend fun revealToday(
        session: AuthenticatedSession,
        goalId: String,
    ): com.zoonk.api.models.PlanRevealToday = revealDay(goalId)

    override suspend fun markPlanRevealed(
        session: AuthenticatedSession,
        goalId: String,
    ) {}

    override suspend fun goalGenerationRun(
        session: AuthenticatedSession,
        goalId: String,
    ): GoalGenerationRun {
        generationReads += goalId
        return GoalGenerationRun(generationId(goalId))
    }

    override suspend fun writeGoal(
        session: AuthenticatedSession,
        goalId: String,
    ) = "run-2"

    override suspend fun archive(
        session: AuthenticatedSession,
        goalId: String,
    ) = Unit

    var advice: (PlanTimeAdviceInput) -> PlanTimeAdvice = { throw ApiException(ApiError.Unavailable) }

    /** Holds every time advice until it completes. */
    var adviceGate: CompletableDeferred<Unit>? = null

    override suspend fun timeAdvice(
        session: AuthenticatedSession,
        goalId: String,
        input: PlanTimeAdviceInput,
    ): PlanTimeAdvice {
        adviceGate?.await()
        return advice(input)
    }

    var cover: (PlanTimeToCoverInput) -> PlanTimeToCover = { throw ApiException(ApiError.Unavailable) }

    val coverAsks = mutableListOf<PlanTimeToCoverInput>()

    /** Holds every time search after the first [coverGateAfter] until it completes. */
    var coverGate: CompletableDeferred<Unit>? = null
    var coverGateAfter = 1
    var coverMostAtOnce = 0
    private var coverAtOnce = 0

    override suspend fun timeToCover(
        session: AuthenticatedSession,
        goalId: String,
        input: PlanTimeToCoverInput,
    ): PlanTimeToCover {
        coverAsks += input
        coverMostAtOnce = maxOf(coverMostAtOnce, ++coverAtOnce)
        try {
            if (coverAsks.size > coverGateAfter) coverGate?.await()
            return cover(input)
        } finally {
            coverAtOnce--
        }
    }

    val uploadedPathnames = mutableListOf<String>()
    val attachRequests = mutableListOf<CreateUploadRequest>()

    override suspend fun uploadFile(
        session: AuthenticatedSession,
        pathname: String,
        file: PickedFile,
    ) {
        uploadedPathnames += pathname
    }

    /** How the upload `attach` returns is read when it's added, and then each time it's read again. */
    var readStatuses = listOf("readable")
    val sourceReads = mutableListOf<String>()

    /** Holds each upload being added until it completes; [attachFailure] fails them. */
    var attachGate: CompletableDeferred<Unit>? = null
    var attachFailure: ApiException? = null

    override suspend fun attach(
        session: AuthenticatedSession,
        request: CreateUploadRequest,
    ): Source {
        attachRequests += request
        attachGate?.await()
        attachFailure?.let { throw it }
        return uploadSource(UPLOAD_ID, readStatuses.first())
    }

    override suspend fun source(
        session: AuthenticatedSession,
        id: String,
    ): Source {
        sourceReads += id
        return uploadSource(id, readStatuses.getOrElse(sourceReads.size) { readStatuses.last() })
    }

    private fun uploadSource(
        id: String,
        readStatus: String,
    ): Source =
        ApiJson.decodeFromString(
            """
            {"fetchedAt":"2026-10-29T12:00:00Z","id":"$id","kind":"upload","language":"pt","mimeType":"text/plain",
             "publisher":null,"readStatus":"$readStatus","reusePolicy":null,"title":"Edital","url":null,"validUntil":null,
             "visibility":"private"}
            """.trimIndent(),
        )

    var researchFailure: ApiException? = null

    override suspend fun dismissUploadRequest(
        session: AuthenticatedSession,
        goalId: UUID,
    ) = Unit

    val researchAnswers = mutableListOf<List<UUID>>()

    override suspend fun answerUploadRequest(
        session: AuthenticatedSession,
        goalId: UUID,
        sourceIds: List<UUID>,
    ) {
        researchFailure?.let { throw it }
        researchAnswers += sourceIds
    }

    var askFailure = ApiException(ApiError.Unavailable)
    val asked = mutableListOf<String>()

    override suspend fun askMaterial(
        session: AuthenticatedSession,
        input: MaterialQuestionInput,
    ): MaterialQuestionAnswer {
        asked += input.question
        throw askFailure
    }

    override fun generations(session: AuthenticatedSession?): GenerationSource {
        generationSessions += session
        return object : GenerationSource {
            override fun events(id: String) = this@FakeOnboardingApi.events

            override suspend fun status(id: String) = Generation.Status.RUNNING
        }
    }

    var placement: Placement = placementOf()
    var answered: (PlacementAnswerInput) -> Placement = { placementOf(status = "done", next = null, answered = 1, complete = true) }
    var writeFailure: ApiException? = null
    var placementReads = 0
    val placementAnswers = mutableListOf<PlacementAnswerInput>()

    /** Holds the placement's reads until it completes. */
    var placementGate: CompletableDeferred<Unit>? = null

    override suspend fun placement(
        session: AuthenticatedSession,
        goalId: String,
    ): Placement {
        placementReads++
        placementGate?.await()
        return placement
    }

    override suspend fun answerPlacement(
        session: AuthenticatedSession,
        goalId: String,
        input: PlacementAnswerInput,
    ): PlacementAnswerResult {
        placementAnswers += input
        writeFailure?.let { throw it }
        placement = answered(input)
        return PlacementAnswerResult(isCorrect = true, placement = placement)
    }

    var sitting: () -> Placement = { placement }
    var sittingsStarted = 0

    override suspend fun startPlacementSitting(
        session: AuthenticatedSession,
        goalId: String,
    ): Placement {
        sittingsStarted++
        writeFailure?.let { throw it }
        placement = sitting()
        return placement
    }

    var placementFinishGate: CompletableDeferred<Unit>? = null
    var completion: PlacementCompletion = completionOf()

    /** The attempt each close named; null for onboarding's, which has none. */
    val finishedAttempts = mutableListOf<UUID?>()

    /** The answers each stop said the learner saw; null for a close that wasn't a stop. */
    val finishedAnswered = mutableListOf<Long?>()

    override suspend fun finishPlacement(
        session: AuthenticatedSession,
        goalId: String,
        fromScratch: Boolean,
        attemptId: UUID?,
        answered: Long?,
    ): PlacementCompletion {
        finishedAttempts += attemptId
        finishedAnswered += answered
        placementFinishGate?.await()
        writeFailure?.let { throw it }
        return completion
    }

    var levelTest: LanguageLevelTest = levelTestOf()
    var levelTestReads = 0
    var prepared = 0
    var levelTestAnswered: (LanguageLevelTestAnswerInput) -> LanguageLevelTest = { levelTestOf(answered = 1, next = DONE_NEXT) }
    val levelTestAnswers = mutableListOf<LanguageLevelTestAnswerInput>()
    var replyLost = false
    var finishedLevelTests = 0

    /** Holds the level test's answers and its close until it completes. */
    var levelTestWriteGate: CompletableDeferred<Unit>? = null

    override suspend fun levelTest(
        session: AuthenticatedSession,
        goalId: String,
        attemptId: UUID?,
    ): LanguageLevelTest {
        levelTestReads++
        return levelTest
    }

    override suspend fun prepareLevelTest(
        session: AuthenticatedSession,
        goalId: String,
    ): LanguageLevelTestGeneration {
        prepared++
        writeFailure?.let { throw it }
        return LanguageLevelTestGeneration(generationId = "bank-run", status = LanguageLevelTestGeneration.Status.STARTED)
    }

    override suspend fun answerLevelTest(
        session: AuthenticatedSession,
        goalId: String,
        input: LanguageLevelTestAnswerInput,
    ): LanguageLevelTest {
        levelTestAnswers += input
        levelTestWriteGate?.await()
        writeFailure?.let { throw it }
        levelTest = levelTestAnswered(input)
        if (replyLost) throw ApiException(ApiError.Network)
        return levelTest
    }

    var levelTestStarts = 0

    /** What a start answers: the test it opened. */
    var startedLevelTest: () -> LanguageLevelTest = { levelTest }

    override suspend fun startLevelTest(
        session: AuthenticatedSession,
        goalId: String,
    ): LanguageLevelTest {
        levelTestStarts++
        writeFailure?.let { throw it }
        return startedLevelTest()
    }

    var levelTestResult = LanguageLevelTestResult(levels = emptyList())

    override suspend fun finishLevelTest(
        session: AuthenticatedSession,
        goalId: String,
        attemptId: UUID?,
    ): LanguageLevelTestResult {
        levelTestWriteGate?.await()
        writeFailure?.let { throw it }
        finishedLevelTests++
        return levelTestResult
    }

    var levelTestOut: LanguageLevelTestOut? = null
    val levelTestOutAnswers = mutableListOf<LanguageLevelTestOutAnswerInput>()

    override suspend fun levelTestOut(
        session: AuthenticatedSession,
        goalId: String,
        attemptId: UUID,
    ) = checkNotNull(levelTestOut)

    override suspend fun startLevelTestOut(
        session: AuthenticatedSession,
        goalId: String,
        level: StartLanguageLevelTestOutInput.Level,
    ): LanguageLevelTestOut {
        writeFailure?.let { throw it }
        return checkNotNull(levelTestOut)
    }

    override suspend fun answerLevelTestOut(
        session: AuthenticatedSession,
        goalId: String,
        input: LanguageLevelTestOutAnswerInput,
    ): LanguageLevelTestOut {
        levelTestOutAnswers += input
        writeFailure?.let { throw it }
        return checkNotNull(levelTestOut)
    }

    override suspend fun finishLevelTestOut(
        session: AuthenticatedSession,
        goalId: String,
        attemptId: UUID,
    ): LanguageLevelTestOut {
        writeFailure?.let { throw it }
        return checkNotNull(levelTestOut)
    }
}

/** Core's rule: the time that covers everything when it's at most 4 hours a day, else the [focus] time it offers. */
fun suggestionFor(
    recommended: Long?,
    focus: Long?,
): PlanTimeToCoverSuggested? =
    when {
        recommended != null && recommended <= MOST_SUGGESTED -> suggestion(PlanTimeToCoverSuggested.Kind.EVERYTHING, recommended)
        focus != null -> suggestion(PlanTimeToCoverSuggested.Kind.FOCUS, focus)
        else -> null
    }

fun suggestion(
    kind: PlanTimeToCoverSuggested.Kind,
    minutes: Long,
) = PlanTimeToCoverSuggested(
    coveredShare = if (kind == PlanTimeToCoverSuggested.Kind.EVERYTHING) 1.0 else 0.6,
    everyTopic = kind == PlanTimeToCoverSuggested.Kind.EVERYTHING,
    kind = kind,
    minutes = minutes,
    split = null,
)

fun coverOf(
    recommended: Long?,
    ready: Boolean = true,
    focus: Long? = null,
) = PlanTimeToCover(
    fittingDate = null,
    most = null,
    ready = ready,
    recommendedMinutes = recommended,
    suggested = suggestionFor(recommended, focus).takeIf { ready },
    targetDate = LocalDate(2030, 11, 8),
    targetDateNamedMonth = false,
)

fun adviceOf(
    share: Double?,
    endDate: LocalDate? = null,
    targetDate: LocalDate? = LocalDate(2030, 11, 8),
) = PlanTimeAdvice(
    coveredShare = share,
    endDate = endDate,
    fullCourseEndDate = null,
    measure = if (targetDate != null) PlanTimeAdvice.Measure.EXAM else PlanTimeAdvice.Measure.GOAL,
    numbers = null,
    ready = true,
    targetDate = targetDate,
    targetDateNamedMonth = false,
)

/** Core's `DAILY_TIME_CHOICES`: 5 and 10 minutes, quarter hours to 4 hours, then half hours to 8 hours. */
val DAILY_TIMES = listOf(5, 10) + (15..240 step 15) + (270..480 step 30)
private const val MOST_SUGGESTED = 240L

fun languageAimOf(
    aim: String? = null,
    targetLanguage: String?,
): String =
    """
    {"aim":${aim?.let { "\"$it\"" } ?: "null"},
     "label":${aim?.let { "\"$it\"" } ?: "null"},
     "targetLanguage":${targetLanguage?.let { "\"$it\"" } ?: "null"},
     "choices":[{"aim":"A2","hours":190},{"aim":"B1","hours":375},{"aim":"B2","hours":550},{"aim":"C1","hours":750}],
     "reasons":[{"reason":"travel","aim":"A2","hours":190},{"reason":"talk","aim":"B1","hours":375},
       {"reason":"work","aim":"B2","hours":550},{"reason":"fluent","aim":"C1","hours":750},
       {"reason":"certificate","aim":null,"hours":null},{"reason":"other","aim":"B1","hours":375}]}
    """.trimIndent()
