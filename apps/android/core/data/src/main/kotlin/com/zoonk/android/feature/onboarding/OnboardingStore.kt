package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Replacement
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.audio.GradeOutcome
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.audio.toGradeOutcome
import com.zoonk.android.feature.onboarding.setup.LevelChoice
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.received
import com.zoonk.api.ApiJson
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.CreateUploadRequestFile
import com.zoonk.api.models.CreateUploadRequestLink
import com.zoonk.api.models.CreateUploadRequestText
import com.zoonk.api.models.Goal
import com.zoonk.api.models.GoalCreateInput
import com.zoonk.api.models.GoalGenerationRun
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestAnswerInput
import com.zoonk.api.models.LanguageLevelTestOut
import com.zoonk.api.models.LanguageLevelTestOutAnswerInput
import com.zoonk.api.models.LanguageLevelTestOutAnswerInputAnswer
import com.zoonk.api.models.MaterialQuestionAnswer
import com.zoonk.api.models.MaterialQuestionInput
import com.zoonk.api.models.Onboarding
import com.zoonk.api.models.OnboardingAnswerInput
import com.zoonk.api.models.OnboardingDraft
import com.zoonk.api.models.OnboardingDraftEdit
import com.zoonk.api.models.OnboardingStep
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAnswerInput
import com.zoonk.api.models.PlacementAnswerResult
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkStartInput
import com.zoonk.api.models.PlanTimeAdvice
import com.zoonk.api.models.PlanTimeAdviceInput
import com.zoonk.api.models.PlanTimeToCover
import com.zoonk.api.models.PlanTimeToCoverInput
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.StartLanguageLevelTestOutInput
import com.zoonk.api.models.TapAnswer
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put
import java.net.URI
import java.net.URISyntaxException
import java.time.Clock
import java.time.Instant
import java.util.TimeZone
import java.util.UUID
import kotlin.coroutines.cancellation.CancellationException
import kotlin.time.Duration.Companion.seconds

/** What a learner's plan or the server's pace refused; any other failure is [WriteOutcome.Failed]. */
sealed interface Refusal {
    data class Limit(
        val limit: UsageLimit,
    ) : Refusal

    /** A guest once the day's AI budget all guests share is spent, or an action that needs an account. */
    data object SignUpRequired : Refusal

    data object SlowDown : Refusal

    data object Unsupported : Refusal

    /** A link whose page has nothing the server can read: nothing was added. */
    data object UnreadableLink : Refusal

    /** Research already read this upload for an earlier ask, so it needs a different one. */
    data object AlreadyRead : Refusal

    /** Material asked about is still being read: nothing was charged, so the same question can be asked again. */
    data object MaterialReading : Refusal

    /** Research was sent only uploads with nothing readable in them, so it recorded nothing. */
    data object UploadUnreadable : Refusal

    /** Material sent with a goal that can't be read anymore, by the ids the app sent: nothing was saved or charged. */
    @Serializable
    data class MaterialUnavailable(
        val sourceIds: List<String>,
    ) : Refusal

    /** The day the goals typed together share is shorter than [minutes], the least that gives each of the [goals] its share. */
    @Serializable
    data class DayTooShort(
        val minutes: Int,
        val goals: Int,
    ) : Refusal
}

sealed interface WriteOutcome<out T> {
    data class Done<T>(
        val value: T,
    ) : WriteOutcome<T>

    data class Refused(
        val refusal: Refusal,
    ) : WriteOutcome<Nothing>

    data object Failed : WriteOutcome<Nothing>

    /** Another session is current now: change nothing on screen. */
    data object Obsolete : WriteOutcome<Nothing>
}

/** What a learner added: its kind picks its mark, and is unknown for material a draft brings back. */
@Serializable
enum class MaterialKind { File, Photo, Link, Text }

@Serializable
data class AttachedSource(
    val id: String,
    val title: String,
    val readStatus: SourceReadStatus = SourceReadStatus.READABLE,
    val kind: MaterialKind? = null,
)

private fun Source.attached() = AttachedSource(id.toString(), title, readStatus)

private val UPLOAD_EXTENSION = Regex("\\.[0-9A-Za-z]{1,10}$")

/** Questions are left before the plan (`plan` alone: it's being built), so no plan is coming yet. */
val Onboarding.questionsLeft: Boolean get() = questionsLeftCount > 0

/** How many questions are left before the plan, the learner's profile questions aside. */
val Onboarding.questionsLeftCount: Int get() = steps.count { it != OnboardingStep.PLAN && it.profileQuestion == null }

/** What a goal still owes before Today shows its day (main's `readOnboardingLeft`). */
enum class OnboardingLeft { Questions, Reveal }

/** Its questions first: a test half done can leave a plan already made, which isn't shown until they're answered. */
fun Onboarding.left(): OnboardingLeft? =
    when {
        questionsLeft -> OnboardingLeft.Questions
        planReadiness.ready && !planRevealed -> OnboardingLeft.Reveal
        else -> null
    }

/** A visitor's first write starts a guest session, as an anonymous sign-in does. */
class OnboardingStore(
    private val api: OnboardingApi,
    private val cache: AppCache,
    private val sessions: SessionSource,
    /** When a refusal arrives, as [Limit.Reached.received] reads it. */
    private val clock: Clock = Clock.systemUTC(),
    private val startGuest: suspend () -> SignInResult,
) {
    /**
     * Each fix answers with the whole new draft. Confirming it gives it a goal, and its room counts the goals followed
     * against the plan's cap, so goal and subscription changes read it again.
     */
    val drafts =
        cache.keyed<String, OnboardingDraft>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.UserSubscription)) { session, id ->
            session?.let { api.draft(it, id) }
        }

    val resume =
        cache.resource(Audience.SignedIn, setOf(DataDomain.Goals)) { session ->
            session?.let { api.resume(it) }
        }

    /** An upload as it is now, read again while it's still being read so its chip learns how the reading ended. */
    val sources = cache.keyed<String, Source>(Audience.SignedIn) { session, id -> session?.let { api.source(it, id) } }

    /** A goal's setup; each answer replies with the whole new setup. */
    val onboardings =
        cache.keyed<String, Onboarding>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel)) {
            session,
            goalId,
            ->
            session?.let { api.onboarding(it, goalId) }
        }

    val revealToday =
        cache.keyed<String, com.zoonk.api.models.PlanRevealToday>(
            Audience.SignedIn,
            setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress),
        ) { session, goalId -> session?.let { api.revealToday(it, goalId) } }

    /** Drafts this process sent from a tap: a draft opened later waits for the learner's own tap. */
    private val sent = mutableSetOf<String>()

    fun wasSentHere(draftId: String) = draftId in sent

    fun forgetSent(draftId: String) {
        sent -= draftId
    }

    /**
     * A paste a goal box outside Start doesn't keep as words, which Start holds as material once it opens. Kept in
     * memory only, since a paste can be past what saved state holds and the clipboard still has it.
     */
    private var handed: PastedMaterial? = null

    fun handOver(material: PastedMaterial) {
        handed = material
    }

    fun takeHandedOver(): PastedMaterial? = handed.also { handed = null }

    /** Reads as whoever is signed in at each read: a visitor's first send signs in a guest while its run is followed. */
    val generations: GenerationSource =
        object : GenerationSource {
            override fun events(id: String) = api.generations(sessions.current).events(id)

            override suspend fun status(id: String) = api.generations(sessions.current).status(id)
        }

    suspend fun sendGoal(
        goal: String,
        language: String,
        sourceIds: List<UUID>? = null,
        materialIntent: GoalUnderstandingInput.MaterialIntent? = null,
    ): WriteOutcome<OnboardingDraft> {
        startAsGuest()?.let { return it }
        val input =
            GoalUnderstandingInput(
                goal = goal,
                language = language,
                materialIntent = materialIntent,
                sourceIds = sourceIds,
                timeZone = TimeZone.getDefault().id,
            )
        return write(setOf(DataDomain.Allowance), replacing = ::replacingDraft) { api.understand(it, input) }
            .also {
                if (it is WriteOutcome.Done) sent += it.value.id.toString()
                resume.invalidate()
            }
    }

    suspend fun markPlanRevealed(goalId: String) =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.UserProgress)) {
            api.markPlanRevealed(it, goalId)
        }

    suspend fun readAgain(draftId: String) = write(setOf(DataDomain.Allowance), replacing = ::replacingDraft) { api.readAgain(it, draftId) }

    suspend fun revise(
        draftId: String,
        edit: OnboardingDraftEdit,
    ) = write(replacing = ::replacingDraft) { api.revise(it, draftId, edit) }

    /**
     * The main goal's id. From a shared plan ([planId]) the goal follows that plan; a learner who
     * owns the plan gets their own goal back.
     *
     * A create from a draft ([draftId]) whose outcome this device doesn't know (cancelled, or failed with no
     * refusal) may have made the goal, so the draft read before it is no longer trusted: it's read again.
     */
    suspend fun createGoals(
        input: GoalCreateInput,
        planId: String? = null,
        draftId: String? = null,
    ): WriteOutcome<String> {
        val outcome =
            try {
                createGoalsWrite(input, planId)
            } catch (e: CancellationException) {
                draftId?.let { drafts[it].invalidate() }
                throw e
            }
        if (outcome == WriteOutcome.Failed) draftId?.let { drafts[it].invalidate() }
        return outcome
    }

    private suspend fun createGoalsWrite(
        input: GoalCreateInput,
        planId: String?,
    ): WriteOutcome<String> =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) { session ->
            if (planId == null) {
                api
                    .createGoals(session, input)
                    .goals
                    .first()
                    .id
                    .toString()
            } else {
                val main = input.goals.first()
                val start =
                    // The draft's time is a default unless the learner said one; setup asks it.
                    PlanLinkStartInput(
                        studyDays = input.studyDays,
                        studyTime = input.studyTime,
                        timeZone = input.timeZone,
                        targetDate = main.targetDate,
                        title = main.title,
                    )
                api.createFromPlanLink(session, planId, start).id.toString()
            }
        }

    /**
     * A Library course as the learner's goal, which opens its setup while that still asks something
     * and Today otherwise; a visitor starts as a guest, and a goal already on the course comes back.
     */
    suspend fun startCourse(
        courseId: String,
        chapterId: String?,
        dailyMinutes: Int?,
        level: LevelChoice?,
        language: String,
    ): WriteOutcome<CourseStarted> {
        startAsGuest()?.let { return it }
        val body = courseStartBody(chapterId, dailyMinutes, level, language, TimeZone.getDefault().id)
        val started =
            write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) {
                api.startCourse(it, courseId, body).id.toString()
            }
        return when (started) {
            is WriteOutcome.Done -> WriteOutcome.Done(CourseStarted(started.value, inSetup(started.value)))
            is WriteOutcome.Refused -> started
            WriteOutcome.Failed -> WriteOutcome.Failed
            WriteOutcome.Obsolete -> WriteOutcome.Obsolete
        }
    }

    /** A visitor's write starts a guest first; what it returns instead when none started. */
    private suspend fun startAsGuest(): WriteOutcome<Nothing>? {
        if (sessions.current != null) return null
        return when (startGuest()) {
            SignInResult.SignedIn -> {
                null
            }

            is SignInResult.Failed -> {
                WriteOutcome.Failed
            }

            SignInResult.Obsolete -> {
                WriteOutcome.Obsolete
            }
        }
    }

    /** Whether a goal's setup still asks something; an unread setup counts as asking. */
    suspend fun inSetup(goalId: String) = setupOf(goalId).inSetup()

    private suspend fun setupOf(goalId: String): Onboarding? {
        val setup = onboardings[goalId]
        setup.load()
        return (setup.state.value as? LoadState.Loaded)?.value
    }

    private fun Onboarding?.inSetup() = this?.questionsLeft != false

    /** A shared plan as its link shows it: its subject and phases, never its owner or their progress. */
    val planLinks =
        cache.keyed<String, PlanLink>(Audience.Viewer, setOf(DataDomain.Goals)) { session, planId -> api.planLink(session, planId) }

    /** A signed-in learner's own goal from a shared plan, at [dailyMinutes] a day; the owner gets their own goal back. */
    suspend fun startFromPlanLink(
        planId: String,
        dailyMinutes: Int,
    ): WriteOutcome<String> =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) { session ->
            api
                .createFromPlanLink(session, planId, PlanLinkStartInput(dailyMinutes.toLong(), timeZone = TimeZone.getDefault().id))
                .id
                .toString()
        }

    /**
     * A language goal whose reason names a certificate moves to that exam: the reply is the new goal's setup. The
     * learner is on the next question while it saves, so it goes on once the setup closes, and a request that stalls
     * past [ANSWER_DEADLINE] says it didn't go through. What sending again can't change is refused.
     */
    suspend fun answer(
        goalId: String,
        input: OnboardingAnswerInput,
    ): WriteOutcome<Onboarding> =
        cache.scope
            .async {
                withTimeoutOrNull(ANSWER_DEADLINE) {
                    write(
                        invalidating = setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel, DataDomain.Memory),
                        replacing = { listOf(onboardings[it.goal.id.toString()].replacing(it)) },
                        refuse = { it.answerRefusal(clock.instant()) },
                    ) { api.answer(it, goalId, input) }
                } ?: WriteOutcome.Failed
            }.await()

    val generationRuns =
        cache.keyed<String, GoalGenerationRun>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, goalId ->
            session?.let { api.goalGenerationRun(it, goalId) }
        }

    private val adviceLane = Mutex()
    private val coverLane = Mutex()

    /** What a daily time and week would cover: the server plans the goal for it without saving anything, one ask at a time. */
    val timeAdvice =
        cache.keyed<AdviceQuery, PlanTimeAdvice>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.LearnerModel)) { session, query ->
            session?.let { adviceLane.withLock { api.timeAdvice(it, query.goal.id.toString(), query.input) } }
        }

    /** The time a dated goal needs on the days asked about: the server plans the goal at each daily time, one ask at a time. */
    val timesToCover =
        cache.keyed<CoverQuery, PlanTimeToCover>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.LearnerModel)) { session, query ->
            session?.let { coverLane.withLock { api.timeToCover(it, query.goal.id.toString(), query.input) } }
        }

    suspend fun writeGoal(goalId: String) = write { api.writeGoal(it, goalId) }

    /** Archives what this onboarding made, so the learner starts over from their words. */
    suspend fun startOver(goalIds: List<String>) =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel)) { session ->
            coroutineScope { goalIds.map { async { api.archive(session, it) } }.awaitAll() }
            Unit
        }

    suspend fun joinWaitlist(
        instrument: String,
        language: String,
    ) = write(setOf(DataDomain.InstrumentWaitlist)) { api.joinWaitlist(it, instrument, language) }

    /**
     * With a [goalId], the upload is that goal's source; without one, onboarding attaches it before the goal exists. A
     * pasted text's [title] names it wherever it shows again.
     */
    suspend fun attachText(
        text: String,
        language: String,
        goalId: UUID? = null,
        title: String? = null,
    ) = attach(
        CreateUploadRequest.CreateUploadRequestTextValue(
            CreateUploadRequestText(
                language = language,
                kind = CreateUploadRequestText.Kind.TEXT,
                text = text,
                goalId = goalId,
                title = title,
            ),
        ),
    )

    suspend fun attachLink(
        url: String,
        language: String,
        goalId: UUID? = null,
    ): WriteOutcome<AttachedSource> {
        val uri =
            try {
                URI(url).takeIf { it.scheme == "http" || it.scheme == "https" }
            } catch (e: URISyntaxException) {
                null
            } ?: return WriteOutcome.Refused(Refusal.UnreadableLink)
        val outcome =
            attach(
                CreateUploadRequest.CreateUploadRequestLinkValue(
                    CreateUploadRequestLink(language = language, kind = CreateUploadRequestLink.Kind.LINK, url = uri, goalId = goalId),
                ),
            )
        return if (outcome == WriteOutcome.Refused(Refusal.Unsupported)) WriteOutcome.Refused(Refusal.UnreadableLink) else outcome
    }

    /**
     * The file's name stays out of its path, as on the web (`getSourceUploadPathname`): Blob's SDK can't sign a path that
     * isn't ASCII. A new id names each file, and its extension tells Blob its type.
     */
    suspend fun attachFile(
        file: PickedFile,
        language: String,
        goalId: UUID? = null,
    ): WriteOutcome<AttachedSource> =
        attach { session ->
            val extension =
                UPLOAD_EXTENSION
                    .find(file.name.trim())
                    ?.value
                    ?.lowercase()
                    .orEmpty()
            val pathname = "sources/${session.accountId}/${UUID.randomUUID()}$extension"
            api.uploadFile(session, pathname, file)
            api.attach(
                session,
                CreateUploadRequest.CreateUploadRequestFileValue(
                    CreateUploadRequestFile(
                        language = language,
                        kind = CreateUploadRequestFile.Kind.FILE,
                        pathname = pathname,
                        goalId = goalId,
                        fileName = file.name,
                    ),
                ),
            )
        }

    suspend fun askMaterial(
        question: String,
        sourceIds: List<String>,
        language: String,
    ): WriteOutcome<MaterialQuestionAnswer> =
        write(setOf(DataDomain.Allowance)) {
            api.askMaterial(it, MaterialQuestionInput(language, question, sourceIds.map(UUID::fromString)))
        }

    /** The learner doesn't have the document: the ask leaves for good, and the plan follows the goal as typed. */
    suspend fun dismissUploadRequest(goalId: UUID) = write(setOf(DataDomain.Goals)) { api.dismissUploadRequest(it, goalId) }

    /** Research reads the uploads and rebuilds the plan from them minutes later. */
    suspend fun answerUploadRequest(
        goalId: UUID,
        sourceIds: List<String>,
    ) = write(setOf(DataDomain.Goals)) { api.answerUploadRequest(it, goalId, sourceIds.map(UUID::fromString)) }

    private suspend fun attach(request: CreateUploadRequest) = attach { session -> api.attach(session, request) }

    /** Adding material a read failed on reads it again, so the answer replaces how that earlier read ended. */
    private suspend fun attach(upload: suspend (AuthenticatedSession) -> Source): WriteOutcome<AttachedSource> =
        when (val outcome = write(setOf(DataDomain.Allowance), replacing = ::replacingSource, write = upload)) {
            is WriteOutcome.Done -> WriteOutcome.Done(outcome.value.attached())
            is WriteOutcome.Refused -> outcome
            WriteOutcome.Failed -> WriteOutcome.Failed
            WriteOutcome.Obsolete -> WriteOutcome.Obsolete
        }

    private fun replacingDraft(draft: OnboardingDraft) = listOf(drafts[draft.id.toString()].replacing(draft))

    private fun replacingSource(source: Source) = listOf(sources[source.id.toString()].replacing(source))

    private suspend fun <T> write(
        invalidating: Set<DataDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        refuse: (ApiException) -> Refusal? = { it.refusal(clock.instant()) },
        write: suspend (AuthenticatedSession) -> T,
    ): WriteOutcome<T> {
        val result =
            cache.mutate<WriteOutcome<T>>(
                invalidating = invalidating,
                replacing = { outcome -> (outcome as? WriteOutcome.Done)?.let { replacing(it.value) }.orEmpty() },
            ) { session ->
                try {
                    WriteOutcome.Done(write(session))
                } catch (e: ApiException) {
                    WriteOutcome.Refused(refuse(e) ?: throw e)
                }
            }
        return when (result) {
            is MutationResult.Done -> result.value
            is MutationResult.Failed -> WriteOutcome.Failed
            MutationResult.Obsolete -> WriteOutcome.Obsolete
        }
    }

    val placements =
        cache.keyed<String, Placement>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.LearnerModel)) { session, goalId ->
            session?.let { api.placement(it, goalId) }
        }

    /** [attemptId] is the test taken from the plan the answer belongs to; onboarding's and the Focus test's have none. */
    suspend fun answerPlacement(
        goalId: String,
        itemId: String,
        answer: TapAnswer,
        durationMs: Long,
        attemptId: UUID? = null,
    ): WriteOutcome<PlacementAnswerResult> =
        write(
            setOf(DataDomain.LearnerModel),
            replacing = { listOf(placements[goalId].replacing(it.placement)) },
        ) { session ->
            val input =
                PlacementAnswerInput(
                    answer = answer,
                    durationMs = durationMs,
                    itemId = UUID.fromString(itemId),
                    attemptId = attemptId,
                    timeZone = TimeZone.getDefault().id,
                )
            api.answerPlacement(session, goalId, input)
        }

    /**
     * Opens an exam's Focus test sitting, whose questions turn on in sessions as the plan and Today say, or a course's
     * test taken from the plan.
     */
    suspend fun startPlacementSitting(goalId: String): WriteOutcome<Placement> =
        write(setOf(DataDomain.Goals), replacing = { listOf(placements[goalId].replacing(it)) }) {
            api.startPlacementSitting(it, goalId)
        }

    /**
     * The API starts writing the lessons the plan now opens with, so nothing else prepares them. A test taken from the
     * plan ([attemptId]) that another device closed first fails; the placement read then says where it is.
     */
    suspend fun finishPlacement(
        goalId: String,
        fromScratch: Boolean,
        attemptId: UUID? = null,
        answered: Long? = null,
    ) = write(setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress)) {
        api.finishPlacement(it, goalId, fromScratch, attemptId, answered)
    }

    /** A language goal's onboarding level test; each answer replies with its next step. */
    val levelTests =
        cache.keyed<String, LanguageLevelTest>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, goalId ->
            session?.let { api.levelTest(it, goalId) }
        }

    /** A level test taken from the plan, by its attempt. */
    val levelTestAttempts =
        cache.keyed<LevelTestAttempt, LanguageLevelTest>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, key ->
            session?.let { api.levelTest(it, key.goalId, key.attemptId) }
        }

    /** The test a step reads: the plan's [attemptId], or onboarding's. */
    fun levelTest(
        goalId: String,
        attemptId: UUID?,
    ) = attemptId?.let { levelTestAttempts[LevelTestAttempt(goalId, it)] } ?: levelTests[goalId]

    suspend fun prepareLevelTest(goalId: String) = write { api.prepareLevelTest(it, goalId) }

    /** Opens the level test, or answers with the one already open. */
    suspend fun startLevelTest(goalId: String) =
        write(
            invalidating = setOf(DataDomain.Goals),
            replacing = { test: LanguageLevelTest -> test.attemptId?.let { listOf(levelTest(goalId, it).replacing(test)) }.orEmpty() },
        ) { api.startLevelTest(it, goalId) }

    /**
     * [answerIndices] answers a level's confirmation, where every right option is picked. [audioDeferred] is "Can't listen
     * now" on a listening question: it ends the test's listening without scoring the question. The plan's row counts the
     * answer, so the plan reads again once it shows.
     */
    suspend fun answerLevelTest(
        goalId: String,
        questionId: String,
        answerIndex: Long?,
        durationMs: Long,
        skipped: Boolean,
        attemptId: UUID? = null,
        answerIndices: List<Long>? = null,
        audioDeferred: Boolean = false,
    ) = write(setOf(DataDomain.LearnerModel), replacing = { listOf(levelTest(goalId, attemptId).replacing(it)) }) {
        api.answerLevelTest(
            it,
            goalId,
            LanguageLevelTestAnswerInput(
                questionId = questionId,
                answerIndex = answerIndex.takeIf { answerIndices == null },
                answerIndices = answerIndices,
                attemptId = attemptId,
                durationMs = durationMs,
                skipped = true.takeIf { skipped },
                audioDeferred = true.takeIf { audioDeferred },
            ),
        )
    }

    /**
     * Saves the test's levels as the plan's start, and with an [attemptId] the plan's skips; null when the test's
     * questions were never written, so it has none to save.
     */
    suspend fun finishLevelTest(
        goalId: String,
        attemptId: UUID? = null,
    ) = write(setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress)) { session ->
        try {
            api.finishLevelTest(session, goalId, attemptId)
        } catch (e: ApiException) {
            if (e.code != "LEVEL_TEST_PREPARING") throw e
            null
        }
    }

    /** A level test-out from the plan, by its attempt; `preparing` while its questions are written. */
    val levelTestOuts =
        cache.keyed<LevelTestAttempt, LanguageLevelTestOut>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, key ->
            session?.let { api.levelTestOut(it, key.goalId, key.attemptId) }
        }

    suspend fun startLevelTestOut(
        goalId: String,
        level: StartLanguageLevelTestOutInput.Level,
    ) = write(replacing = { test: LanguageLevelTestOut ->
        listOf(levelTestOuts[LevelTestAttempt(goalId, test.attemptId)].replacing(test))
    }) {
        api.startLevelTestOut(it, goalId, level)
    }

    suspend fun answerLevelTestOut(
        goalId: String,
        attemptId: UUID,
        itemId: String,
        answer: LanguageLevelTestOutAnswerInputAnswer,
        durationMs: Long,
    ) = write(
        setOf(DataDomain.LearnerModel),
        replacing = { test: LanguageLevelTestOut -> listOf(levelTestOuts[LevelTestAttempt(goalId, attemptId)].replacing(test)) },
    ) {
        api.answerLevelTestOut(
            it,
            goalId,
            LanguageLevelTestOutAnswerInput(
                answer = answer,
                durationMs = durationMs,
                itemId = UUID.fromString(itemId),
                attemptId = attemptId,
                timeZone = TimeZone.getDefault().id,
            ),
        )
    }

    /** Skips the level's lessons whose topics the answers confirmed. */
    suspend fun finishLevelTestOut(
        goalId: String,
        attemptId: UUID,
    ) = write(
        setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress),
        replacing = { test: LanguageLevelTestOut -> listOf(levelTestOuts[LevelTestAttempt(goalId, attemptId)].replacing(test)) },
    ) { api.finishLevelTestOut(it, goalId, attemptId) }
}

/** The attempt a level test taken from the plan reads by; null for onboarding's. */
val LanguageLevelTest.attemptId: UUID?
    get() =
        when (this) {
            is LanguageLevelTest.LanguageLevelTestUnknownValue -> null
            is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.attemptId
            is LanguageLevelTest.LanguageLevelTestReadyValue -> value.attemptId
        }

/** A language goal's level test or level test-out taken from the plan. */
data class LevelTestAttempt(
    val goalId: String,
    val attemptId: UUID,
)

/**
 * [period] is `day`, `rolling30Days` or `total`; [resource] what ran out (`goal`, `activeGoals`, `upload`); [tier] `guest`,
 * `free` or `plus`; [availableAt] when one more fits, for a cap counted over the last 30 days.
 */
@Serializable
data class UsageLimit(
    val period: String,
    val resource: String,
    val tier: String,
    val availableAt: String? = null,
) {
    /** As the app's limits word it, so every gate reads the same. */
    val reached: Limit.Reached
        get() =
            Limit.Reached(
                LimitTier.entries.firstOrNull { it.name.equals(tier, ignoreCase = true) } ?: LimitTier.Free,
                LimitPeriod.entries.firstOrNull { it.name.equals(period, ignoreCase = true) },
                availableAt?.let { runCatching { Instant.parse(it) }.getOrNull() },
            )

    /** As this device received it: [Limit.Reached.received]. */
    fun received(now: Instant): UsageLimit =
        if (reached.received(now).availableAt ==
            null
        ) {
            copy(availableAt = null)
        } else {
            this
        }
}

@Serializable
private class LimitDetails(
    val limit: UsageLimit,
)

/** Past this, an onboarding answer that hasn't come back says it didn't save instead of spinning: the API answers in about 3 s at worst. */
val ANSWER_DEADLINE = 15.seconds

/**
 * Sending these again can't change the answer, so they're refusals; a lost request, a sign-in that ended and "slow
 * down" go out again.
 */
private fun ApiException.answerRefusal(receivedAt: Instant): Refusal? =
    refusal(receivedAt)?.takeUnless { it == Refusal.SlowDown }
        ?: Refusal.Unsupported.takeIf { status?.let { it in 400..499 && it != 401 && it != 429 } == true }

/** Usage limits nest the limit under `details.limit`; goal limits send it as `details`; any other 429 asks to slow down. */
internal fun ApiException.refusal(receivedAt: Instant): Refusal? =
    when (code) {
        "SIGN_UP_REQUIRED", "ACCOUNT_REQUIRED" -> {
            Refusal.SignUpRequired
        }

        "SLOW_DOWN", "RATE_LIMIT_EXCEEDED" -> {
            Refusal.SlowDown
        }

        "UNPROCESSABLE_ENTITY" -> {
            Refusal.Unsupported
        }

        "UPLOAD_ALREADY_READ" -> {
            Refusal.AlreadyRead
        }

        "materialReading" -> {
            Refusal.MaterialReading
        }

        "UPLOAD_UNREADABLE" -> {
            Refusal.UploadUnreadable
        }

        "MATERIAL_UNAVAILABLE" -> {
            details?.decode<Refusal.MaterialUnavailable>()
        }

        "USAGE_LIMIT_REACHED" -> {
            details
                ?.decode<LimitDetails>()
                ?.limit
                ?.received(receivedAt)
                ?.let(Refusal::Limit)
        }

        "GOAL_LIMIT_REACHED" -> {
            details?.decode<UsageLimit>()?.received(receivedAt)?.let(Refusal::Limit)
        }

        "DAY_TOO_SHORT" -> {
            details?.decode<Refusal.DayTooShort>()
        }

        else -> {
            Refusal.SlowDown.takeIf { status == TOO_MANY_REQUESTS }
        }
    }

private const val TOO_MANY_REQUESTS = 429

private inline fun <reified T> JsonElement.decode(): T? =
    try {
        ApiJson.decodeFromJsonElement<T>(jsonObject)
    } catch (e: SerializationException) {
        null
    } catch (e: IllegalArgumentException) {
        null
    }

/** Keyed by the whole [goal], so an answer that changed it (a new date, level or purpose) reads again. */
@Serializable
data class AdviceQuery(
    val goal: Goal,
    val input: PlanTimeAdviceInput,
)

@Serializable
data class CoverQuery(
    val goal: Goal,
    val input: PlanTimeToCoverInput,
)

data class CourseStarted(
    val goalId: String,
    val inSetup: Boolean,
)

/** A quick test sends `level: null`, which differs from leaving the level for the setup to ask. */
internal fun courseStartBody(
    chapterId: String?,
    dailyMinutes: Int?,
    level: LevelChoice?,
    language: String,
    timeZone: String,
) = buildJsonObject {
    chapterId?.let { put("chapterId", it) }
    dailyMinutes?.let { put("dailyMinutes", it) }
    put("language", language)
    when (level) {
        is LevelChoice.Own -> {
            put("level", level.level.value)
        }

        LevelChoice.QuickTest -> {
            put("level", JsonNull)
        }

        null -> {}
    }
    put("timeZone", timeZone)
}
