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
import com.zoonk.api.models.GoalCreateResponse
import com.zoonk.api.models.GoalGenerationRun
import com.zoonk.api.models.GoalStart
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestAnswerInput
import com.zoonk.api.models.LanguageLevelTestGeneration
import com.zoonk.api.models.LanguageLevelTestResult
import com.zoonk.api.models.MaterialQuestionAnswer
import com.zoonk.api.models.MaterialQuestionInput
import com.zoonk.api.models.OnboardingDraftSource
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OnboardingResume
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathOnboardingDraftEdit
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAnswerInput
import com.zoonk.api.models.PlacementAnswerResult
import com.zoonk.api.models.PlacementCompletion
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkStartInput
import com.zoonk.api.models.ReleaseConfirmedSetupInput
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.StartMaterial
import com.zoonk.api.models.StartMaterialInput
import com.zoonk.api.models.TodayUploadRequest
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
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
    opening: String = "null",
    guide: String = draftGuide(),
): PathOnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":$activeGoalsLeft,"opening":$opening,"guide":$guide,"generationId":null,"goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"$prompt","sources":[],"status":"understood","timeZone":"UTC","understanding":$understanding}""",
    )

/** A reading that asks the learner [question]; no [choices] asks for their own words. */
fun clarifyingUnderstanding(
    question: String,
    choices: List<String> = emptyList(),
): String = """{"status":"unclear","question":"$question","choices":[${choices.joinToString { "\"$it\"" }}]}"""

/**
 * A goal's guide: lesson 1 written when [preparationMinutes] is null. [steps] are the four steps' states, goal first; a
 * later goal passes [firstGoal] false.
 */
fun draftGuide(
    preparationMinutes: Int? = 2,
    planQuestions: Int = 2,
    aboutYouQuestions: Int = 0,
    testMinutes: Int? = null,
    firstGoal: Boolean = true,
    steps: List<String> = listOf("done", "current", "todo", "todo"),
    lessonState: String = if (preparationMinutes == null) "ready" else "writing",
    lessonTitle: String? = null,
    goalAnswers: List<String> = emptyList(),
    questionsLater: Boolean = false,
): String {
    val shown =
        listOf("goal", "personalize", "lesson", "plan")
            .zip(steps)
            .joinToString(",") { (key, state) -> """{"key":"$key","state":"$state"}""" }
    val title = lessonTitle?.let { "\"$it\"" } ?: "null"
    val answers = goalAnswers.joinToString(",") { "\"$it\"" }
    return """{"aboutYouQuestions":$aboutYouQuestions,"firstGoal":$firstGoal,"goalAnswers":[$answers],""" +
        """"lesson":{"preparationMinutes":$preparationMinutes,"state":"$lessonState","title":$title},""" +
        """"planQuestions":$planQuestions,"questionsLater":$questionsLater,"steps":[$shown],"testMinutes":$testMinutes}"""
}

fun failedDraft(): PathOnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":null,"opening":null,"guide":null,"generationId":null,"goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"pass the bar exam","sources":[],"status":"failed","timeZone":"UTC","understanding":null}""",
    )

fun readingDraft(prompt: String = "pass the bar exam"): PathOnboardingDraft =
    ApiJson.decodeFromString(
        """{"activeGoalsLeft":null,"opening":null,"guide":null,"generationId":"run-1","goalId":null,"id":"$DRAFT_ID","materialIntent":null,"materialMissing":false,"prompt":"$prompt","sources":[],"status":"understanding","timeZone":"UTC","understanding":null}""",
    )

fun goalsUnderstanding(
    title: String = "Pass the bar exam",
    details: String = """{"onboardingId":"$DRAFT_ID"}""",
    examDates: String = "[]",
    targetDate: String? = null,
    contentCountry: String = "null",
) = """
    {"status":"goals",
     "goals":[{"cutoff":null,"examDates":$examDates,"contentCountry":$contentCountry,"subjectIsDiscipline":false,
       "draft":{"kind":"exam","language":"en","prompt":"pass the bar exam","title":"$title","displayName":"$title","details":$details${targetDate?.let {
    ""","targetDate":"$it""""
} ?: ""}}}]}
    """.trimIndent()

internal fun goalCreated(): GoalCreateResponse =
    ApiJson.decodeFromString(
        """
        {"generations":[],"refused":[],"firstLesson":null,"goals":[{"createdAt":"2026-10-28T12:00:00Z","details":{},
         "examBlueprintId":null,"id":"$GOAL_ID","isActive":true,"kind":"exam","language":"en","plan":null,"primaryCourseId":null,
         "prompt":"pass the bar exam","status":"active","examDate":null,"targetLanguage":null,
         "targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"rebuild":"none","contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"timezone":null,"title":"Pass the bar exam","displayName":"Bar exam"}]}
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

/** A free learner with [left] of three uploads left today. */
fun uploadAllowance(left: Int): AllowanceResponse =
    ApiJson.decodeFromString(
        """
        {"tier":"free","activeGoals":{"limit":1,"used":0},"examPrep":{"includesMockExams":false},"generatedLessons":null,
          "resets":{"day":"2026-10-29T00:00:00Z"},
          "items":[{"kind":"upload","dailyLimit":3,"fairUseDailyLimit":null,"remaining":$left,"totalLimit":null,
            "usedToday":${3 - left},"usedTotal":${3 - left},"availableAt":null,"rollingLimit":null,"usedLast30Days":${3 - left}}]}
        """.trimIndent(),
    )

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
    firstLesson: String = "null",
    planRevealed: Boolean = false,
    canTailor: Boolean = false,
    bookedExam: Boolean = false,
    languageAim: String = if (kind == "language") languageAimOf(targetLanguage = targetLanguage) else "null",
    placement: String = "null",
    decidesWhatFollows: List<String> = emptyList(),
    guide: String = draftGuide(preparationMinutes = null),
    required: List<String> = emptyList(),
): PathOnboarding =
    ApiJson.decodeFromString(
        """
        {"bookedExam":$bookedExam,"decidesWhatFollows":[${decidesWhatFollows.joinToString(
            ",",
        ) {
            "\"$it\""
        }}],"contentCountry":{"picked":null,"defaultCountry":{"code":"US","name":"United States"},"suggested":[]},"dateProblem":null,"examChoices":$examChoices,"examDays":null,"examSubjects":[],"generationId":null,"goalIds":["$goalId"],"guide":$guide,"required":[${required.joinToString(
            ",",
        ) { "\"$it\"" }}],
         "canTailor":$canTailor,"placement":$placement,"languageAim":$languageAim,"firstLesson":$firstLesson,"planRevealed":$planRevealed,"profile":{"memoryEnabled":true,"questions":[]},"planReadiness":{"readingNotice":false,"ready":$planReady},"quickTestMinutes":2,"steps":[${steps.joinToString(
            ",",
        ) { "\"$it\"" }}],
         "goal":{"createdAt":"2026-10-28T12:00:00Z","details":$details,"examBlueprintId":null,"id":"$goalId",
          "isActive":true,"kind":"$kind","language":"en","plan":null,"primaryCourseId":null,"prompt":"learn statistics","status":"active",
          "examDate":${targetDate?.let {
            "\"$it\""
        } ?: "null"},"targetLanguage":${targetLanguage?.let {
            "\"$it\""
        } ?: "null"},"targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"rebuild":"none","contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"timezone":null,"title":"Learn statistics","displayName":"Statistics"}}
        """.trimIndent(),
    )

private fun planLinkOf(): PlanLink =
    ApiJson.decodeFromString(
        """
        {"owner":null,
         "outline":{"estimatedMinutes":48,"goalKind":"exam","language":"en","lessons":12,"targetLanguage":null,
          "stages":[{"lessons":12,"topics":[{"lessons":12,"name":"Constitutional law"}]}],
          "subject":{"title":"Bar exam","description":"Pass the state bar on the first try."}}}
        """.trimIndent(),
    )

class FakeOnboardingApi : OnboardingApi {
    var understood: suspend (String) -> PathOnboardingDraft = { understoodDraft(prompt = it) }
    var draft: PathOnboardingDraft = understoodDraft()
    var refusal: ApiException? = null
    var events: Flow<GenerationEvent> = flowOf()

    /** What the run says once its stream closes without saying how it ended. */
    var generationStatus = Generation.Status.RUNNING
    val generationSessions = mutableListOf<AuthenticatedSession?>()
    val understandCalls = mutableListOf<GoalUnderstandingInput>()
    val revisions = mutableListOf<PathOnboardingDraftEdit>()
    val drafts = mutableListOf<String>()
    val created = mutableListOf<PathGoalCreateInput>()
    val fromPlans = mutableListOf<Pair<String, PlanLinkStartInput>>()
    val sessions = mutableListOf<AuthenticatedSession>()

    override suspend fun understand(
        session: AuthenticatedSession,
        input: GoalUnderstandingInput,
    ): PathOnboardingDraft {
        sessions += session
        understandCalls += input
        refusal?.let { throw it }
        return understood(input.goal)
    }

    override suspend fun draft(
        session: AuthenticatedSession,
        id: String,
    ): PathOnboardingDraft {
        drafts += id
        draftGate?.await()
        draftFailure?.let { throw it }
        return draft
    }

    /** Holds each draft read until it completes; [draftFailure] fails them. */
    var draftGate: CompletableDeferred<Unit>? = null
    var draftFailure: ApiException? = null

    var material = StartMaterial(revision = null, sources = emptyList())
    var materialReadGate: CompletableDeferred<Unit>? = null
    var materialReadFailure: ApiException? = null
    var materialWriteGate: CompletableDeferred<Unit>? = null
    var materialFailure: ApiException? = null
    val materialWrites = mutableListOf<StartMaterialInput>()

    override suspend fun startMaterial(session: AuthenticatedSession): StartMaterial {
        materialReadGate?.await()
        materialReadFailure?.let { throw it }
        return material
    }

    override suspend fun saveStartMaterial(
        session: AuthenticatedSession,
        input: StartMaterialInput,
    ): StartMaterial {
        materialWrites += input
        materialWriteGate?.await()
        materialFailure?.let { throw it }
        check(input.revision == material.revision)
        material = StartMaterial(revision = UUID.randomUUID(), sources = input.sourceIds.map { draftSource("Notes.pdf", id = it) })
        return material
    }

    var resume = OnboardingResume(resume = null)

    override suspend fun resume(session: AuthenticatedSession) = resume

    var readsAgain = 0
    var readAgainGate: CompletableDeferred<Unit>? = null

    override suspend fun readAgain(
        session: AuthenticatedSession,
        id: String,
    ): PathOnboardingDraft {
        readsAgain++
        readAgainGate?.await()
        return draft
    }

    override suspend fun revise(
        session: AuthenticatedSession,
        id: String,
        edit: PathOnboardingDraftEdit,
    ): PathOnboardingDraft {
        revisions += edit
        return draft
    }

    var createResult = goalCreated()
    val releases = mutableListOf<Pair<String, ReleaseConfirmedSetupInput>>()

    override suspend fun releaseConfirmedSetup(
        session: AuthenticatedSession,
        draftId: String,
        input: ReleaseConfirmedSetupInput,
    ) {
        releases += draftId to input
        refusal?.let { throw it }
        draft = draft.copy(goalId = null)
    }

    override suspend fun createGoals(
        session: AuthenticatedSession,
        input: PathGoalCreateInput,
    ): GoalCreateResponse {
        created += input
        createGate?.await()
        refusal?.let { throw it }
        return createResult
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
    ): GoalStart {
        courseStarts += courseId to body
        courseStartGate?.await()
        refusal?.let { throw it }
        return GoalStart(goal = goalCreated().goals.single(), onboardingMissions = null)
    }

    override suspend fun createFromPlanLink(
        session: AuthenticatedSession,
        planId: String,
        input: PlanLinkStartInput,
    ): GoalStart {
        fromPlans += planId to input
        refusal?.let { throw it }
        return GoalStart(goal = goalCreated().goals.single(), onboardingMissions = null)
    }

    override suspend fun joinWaitlist(
        session: AuthenticatedSession,
        instrument: String,
        language: String,
    ) = Unit

    var setup: (String) -> PathOnboarding = { throw ApiException(ApiError.NotFound) }
    val answers = mutableListOf<Pair<String, PathOnboardingAnswerInput>>()
    var reply: (String, PathOnboardingAnswerInput) -> PathOnboarding = { goalId, _ -> setup(goalId) }

    /** Holds every answer until it completes. */
    var answerGate: CompletableDeferred<Unit>? = null

    val tailored = mutableListOf<String>()

    override suspend fun onboarding(
        session: AuthenticatedSession,
        goalId: String,
        tailor: Boolean,
    ): PathOnboarding {
        if (tailor) tailored += goalId
        return setup(goalId)
    }

    override suspend fun answer(
        session: AuthenticatedSession,
        goalId: String,
        input: PathOnboardingAnswerInput,
        tailor: Boolean,
    ): PathOnboarding {
        if (tailor) tailored += goalId
        answers += goalId to input
        answerGate?.await()
        refusal?.let { throw it }
        return reply(goalId, input)
    }

    var generationId: (String) -> String? = { null }
    val generationReads = mutableListOf<String>()

    var revealedMissions: OnboardingMissions? = null

    override suspend fun markPlanRevealed(
        session: AuthenticatedSession,
        goalId: String,
    ) = revealedMissions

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

    val archived = mutableListOf<String>()

    override suspend fun archive(
        session: AuthenticatedSession,
        goalId: String,
    ) {
        archived += goalId
    }

    var uploadFailure: ApiException? = null
    val uploadedPathnames = mutableListOf<String>()
    val attachRequests = mutableListOf<CreateUploadRequest>()

    override suspend fun uploadFile(
        session: AuthenticatedSession,
        pathname: String,
        file: PickedFile,
    ) {
        uploadFailure?.let { throw it }
        uploadedPathnames += pathname
    }

    /** How the upload `attach` returns is read when it's added, and then each time it's read again. */
    var readStatuses = listOf("readable")
    val sourceReads = mutableListOf<String>()

    /** Holds each upload being added until it completes; [attachFailure] fails them. */
    var attachGate: CompletableDeferred<Unit>? = null
    var attachFailure: ApiException? = null

    /** One turn per upload, in the order they're added: each completes with the failure it throws, or null to land. */
    val attachTurns = ArrayDeque<CompletableDeferred<ApiException?>>()

    /** The source id each upload lands as, in the order they're attached; [UPLOAD_ID] once they run out. */
    val uploadIds = ArrayDeque<String>()

    override suspend fun attach(
        session: AuthenticatedSession,
        request: CreateUploadRequest,
    ): Source {
        attachRequests += request
        val id = uploadIds.removeFirstOrNull() ?: UPLOAD_ID
        attachTurns.removeFirstOrNull()?.let { turn -> turn.await()?.let { throw it } }
        attachGate?.await()
        attachFailure?.let { throw it }
        return uploadSource(id, readStatuses.first())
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

            override suspend fun status(id: String) = generationStatus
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
    var levelTestReadFailure: ApiException? = null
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
        levelTestReadFailure?.let { throw it }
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

    var levelTestResult = LanguageLevelTestResult(levels = emptyList(), onboardingMissions = null)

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
}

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
