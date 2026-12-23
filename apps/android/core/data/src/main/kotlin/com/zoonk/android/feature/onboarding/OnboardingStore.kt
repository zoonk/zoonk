package com.zoonk.android.feature.onboarding

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.GenerationSource
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Replacement
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.ShownFailure
import com.zoonk.android.data.ShownFailures
import com.zoonk.android.data.SignInResult
import com.zoonk.android.feature.missions.MissionMoments
import com.zoonk.android.feature.onboarding.setup.LevelChoice
import com.zoonk.android.feature.profile.profileQuestion
import com.zoonk.android.feature.questions.requireAskable
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.received
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AllowanceResponse
import com.zoonk.api.models.CreateUploadRequest
import com.zoonk.api.models.CreateUploadRequestFile
import com.zoonk.api.models.CreateUploadRequestLink
import com.zoonk.api.models.CreateUploadRequestText
import com.zoonk.api.models.GoalClarificationAnswer
import com.zoonk.api.models.GoalGenerationRun
import com.zoonk.api.models.GoalUnderstandingInput
import com.zoonk.api.models.LanguageLevelTest
import com.zoonk.api.models.LanguageLevelTestAnswerInput
import com.zoonk.api.models.MaterialQuestionAnswer
import com.zoonk.api.models.MaterialQuestionInput
import com.zoonk.api.models.OnboardingFirstLesson
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.OnboardingPlacement
import com.zoonk.api.models.PathGoalCreateInput
import com.zoonk.api.models.PathOnboarding
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathOnboardingDraftEdit
import com.zoonk.api.models.PathOnboardingStep
import com.zoonk.api.models.Placement
import com.zoonk.api.models.PlacementAnswerInput
import com.zoonk.api.models.PlacementAnswerResult
import com.zoonk.api.models.PlanLink
import com.zoonk.api.models.PlanLinkStartInput
import com.zoonk.api.models.ReleaseConfirmedSetupInput
import com.zoonk.api.models.SetupReplacement
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.StartMaterial
import com.zoonk.api.models.StartMaterialInput
import com.zoonk.api.models.TapAnswer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.KSerializer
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

    /**
     * A guest's material past what a guest can add, refused whole: [bound] is `pages` (more than one), `characters` (too
     * much text) or `size` (over [GUEST_MAX_UPLOAD_BYTES], caught before it's sent).
     */
    data class GuestBound(
        val bound: String,
    ) : Refusal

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

/** The biggest file a guest can add, as the API's upload token allows it. */
const val GUEST_MAX_UPLOAD_BYTES = 5L * 1024 * 1024

/** What the uploads route reads. */
val UPLOAD_CONTENT_TYPES =
    setOf(
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "text/plain",
        "text/markdown",
        "text/csv",
        "image/jpeg",
        "image/png",
        "image/webp",
    )

private const val MAX_UPLOAD_BYTES = 20L * 1024 * 1024

private val UPLOAD_EXTENSION = Regex("\\.[0-9A-Za-z]{1,10}$")

/** What a goal still owes before Today shows its day (main's `readOnboardingLeft`); its questions never hold it. */
enum class OnboardingLeft { Reveal, Test, Result }

fun PathOnboarding.left(): OnboardingLeft? =
    when {
        steps.firstOrNull() == PathOnboardingStep.PLACEMENT && placement?.mode == OnboardingPlacement.Mode.RESUME -> {
            if (placement?.resultReady == true) OnboardingLeft.Result else OnboardingLeft.Test
        }

        planReadiness.ready && !planRevealed -> {
            OnboardingLeft.Reveal
        }

        else -> {
            null
        }
    }

/** The goals a create made, main goal first, and its lesson 1 as just saved: open it at once when it's ready. */
data class CreatedGoals(
    val ids: List<String>,
    val firstLesson: OnboardingFirstLesson? = null,
    /** The onboarding missions making them finished, played over where the learner goes next. */
    val missions: OnboardingMissions? = null,
)

/** A visitor's first write starts a guest session, as an anonymous sign-in does. */
class OnboardingStore(
    private val api: OnboardingApi,
    private val cache: AppCache,
    private val sessions: SessionSource,
    /** When a refusal arrives, as [Limit.Reached.received] reads it. */
    private val clock: Clock = Clock.systemUTC(),
    /** Where a goal box keeps the text it holds on the device, for a reclaimed process to find. */
    val heldTexts: HeldTexts = HeldTexts.Unkept,
    val allowance: Resource<AllowanceResponse>? = null,
    private val deviceDrafts: DraftStore? = null,
    /** Where a test's screen hands the missions its finish earned as it goes. */
    val missionMoments: MissionMoments = MissionMoments(),
    private val startGuest: suspend () -> SignInResult,
) {
    fun <T> openDraft(
        key: String,
        serializer: KSerializer<T>,
    ) = sessions.current?.let { deviceDrafts?.open(it, key, serializer) }

    /**
     * Each fix answers with the whole new draft. Confirming it gives it a goal, and its room counts the goals followed
     * against the plan's cap, so goal and subscription changes read it again.
     */
    val drafts =
        cache.keyed<String, PathOnboardingDraft>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.UserSubscription)) { session, id ->
            session?.let { api.draft(it, id) }
        }

    fun startMaterial(sessionKey: String) =
        cache.resource(Audience.SignedIn) { session ->
            session?.takeIf { it.localId == sessionKey }?.let { api.startMaterial(it) }
        }

    suspend fun saveStartMaterial(
        sessionKey: String,
        startMaterial: Resource<StartMaterial>,
        input: StartMaterialInput,
    ): MutationResult<StartMaterial> {
        if (sessions.current?.localId != sessionKey) return MutationResult.Obsolete
        return cache.mutate(replacing = { listOf(startMaterial.replacing(it)) }) { api.saveStartMaterial(it, input) }
    }

    val resume =
        cache.resource(Audience.SignedIn, setOf(DataDomain.Goals)) { session ->
            session?.let { api.resume(it) }
        }

    /** An upload as it is now, read again while it's still being read so its chip learns how the reading ended. */
    val sources = cache.keyed<String, Source>(Audience.SignedIn) { session, id -> session?.let { api.source(it, id) } }

    /** A goal's setup; each answer replies with the whole new setup. */
    val onboardings =
        cache.keyed<String, PathOnboarding>(
            Audience.SignedIn,
            setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel),
        ) {
            session,
            goalId,
            ->
            session?.let { api.onboarding(it, goalId) }
        }

    /** A goal's setup while the learner tailors the plan: every step still ahead, also once lesson 1 was started. */
    val tailorings =
        cache.keyed<String, PathOnboarding>(
            Audience.SignedIn,
            setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel),
        ) {
            session,
            goalId,
            ->
            session?.let { api.onboarding(it, goalId, tailor = true) }
        }

    fun onboarding(
        goalId: String,
        tailor: Boolean,
    ) = if (tailor) tailorings[goalId] else onboardings[goalId]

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
        replacement: SetupReplacement? = null,
        answering: GoalClarificationAnswer? = null,
    ): WriteOutcome<PathOnboardingDraft> {
        startAsGuest()?.let { return it }
        val input =
            GoalUnderstandingInput(
                goal = goal,
                language = language,
                answering = answering,
                materialIntent = materialIntent,
                replacing = replacement,
                sourceIds = sourceIds,
                timeZone = TimeZone.getDefault().id,
            )
        val domains =
            if (replacement ==
                null
            ) {
                setOf(DataDomain.Allowance)
            } else {
                setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel, DataDomain.Allowance)
            }
        return request(domains, replacing = ::replacingDraft) { api.understand(it, input) }
            .also {
                if (it is WriteOutcome.Done) sent += it.value.id.toString()
                resume.invalidate()
            }
    }

    suspend fun markPlanRevealed(goalId: String) =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.UserProgress)) {
            api.markPlanRevealed(it, goalId)
        }

    suspend fun readAgain(draftId: String) =
        request(setOf(DataDomain.Allowance), replacing = ::replacingDraft) { api.readAgain(it, draftId) }

    suspend fun revise(
        draftId: String,
        edit: PathOnboardingDraftEdit,
    ) = write(replacing = ::replacingDraft) { api.revise(it, draftId, edit) }

    /**
     * The created goals' ids, main goal first. From a shared plan ([planId]) the goal follows that plan; a learner who
     * owns the plan gets their own goal back.
     *
     * A create from a draft ([draftId]) whose outcome this device doesn't know (cancelled, or failed with no
     * refusal) may have made the goal, so the draft read before it is no longer trusted: it's read again.
     */
    suspend fun createGoals(
        input: PathGoalCreateInput,
        planId: String? = null,
        draftId: String? = null,
    ): WriteOutcome<CreatedGoals> {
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
        input: PathGoalCreateInput,
        planId: String?,
    ): WriteOutcome<CreatedGoals> =
        request(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) { session ->
            if (planId == null) {
                val created = api.createGoals(session, input)
                check(created.goals.isNotEmpty())
                CreatedGoals(created.goals.map { it.id.toString() }, created.firstLesson, created.onboardingMissions)
            } else {
                val main = input.goals.first()
                val start =
                    PlanLinkStartInput(
                        timeZone = input.timeZone,
                        targetDate = main.targetDate,
                        title = main.title,
                    )
                val started = api.createFromPlanLink(session, planId, start)
                CreatedGoals(listOf(started.goalId), missions = started.missions)
            }
        }

    /**
     * A Library course as the learner's goal, which opens its setup while that still asks something
     * and Today otherwise; a visitor starts as a guest, and a goal already on the course comes back.
     */
    suspend fun startCourse(
        courseId: String,
        chapterId: String?,
        level: LevelChoice?,
        language: String,
    ): WriteOutcome<CourseStarted> {
        startAsGuest()?.let { return it }
        val body = courseStartBody(chapterId, level, language, TimeZone.getDefault().id)
        val started =
            request(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) {
                api.startCourse(it, courseId, body)
            }
        return when (started) {
            is WriteOutcome.Done -> {
                val goalId =
                    started.value.goal.id
                        .toString()
                val setup = setupOf(goalId)
                val ready = setup?.firstLesson?.takeIf { it.status == OnboardingFirstLesson.Status.READY }
                WriteOutcome.Done(CourseStarted(goalId, setup.inSetup(), ready?.id?.toString(), started.value.onboardingMissions))
            }

            is WriteOutcome.Refused -> {
                started
            }

            WriteOutcome.Failed -> {
                WriteOutcome.Failed
            }

            WriteOutcome.Obsolete -> {
                WriteOutcome.Obsolete
            }
        }
    }

    /** A visitor's write starts a guest first; what it returns instead when none started. */
    internal suspend fun startAsGuest(): WriteOutcome<Nothing>? {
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

    /** Whether a goal's setup isn't over (its plan not shown yet); an unread setup counts as not over. */
    suspend fun inSetup(goalId: String) = setupOf(goalId).inSetup()

    private suspend fun setupOf(goalId: String): PathOnboarding? {
        val setup = onboardings[goalId]
        setup.load()
        return (setup.state.value as? LoadState.Loaded)?.value
    }

    private fun PathOnboarding?.inSetup() = this?.planRevealed != true

    /** A shared plan as its link shows it: its subject and phases, never its owner or their progress. */
    val planLinks =
        cache.keyed<String, PlanLink>(Audience.Viewer, setOf(DataDomain.Goals)) { session, planId -> api.planLink(session, planId) }

    /** The learner's own goal from a shared plan, a visitor's as a guest; the owner gets their own goal back. */
    suspend fun startFromPlanLink(
        planId: String,
        language: String,
    ): WriteOutcome<PlanLinkStarted> {
        startAsGuest()?.let { return it }
        val start = PlanLinkStartInput(language = language, timeZone = TimeZone.getDefault().id)
        return request(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.Allowance)) { session ->
            api.createFromPlanLink(session, planId, start)
        }
    }

    /**
     * A language goal whose reason names a certificate moves to that exam: the reply is the new goal's setup. The
     * learner is on the next question while it saves, so it goes on once the setup closes, and a request that stalls
     * past [ANSWER_DEADLINE] says it didn't go through. What sending again can't change is refused.
     */
    suspend fun answer(
        goalId: String,
        input: PathOnboardingAnswerInput,
        tailor: Boolean = false,
    ): WriteOutcome<PathOnboarding> =
        cache.save {
            withTimeoutOrNull(ANSWER_DEADLINE) {
                request(
                    invalidating = setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel, DataDomain.Memory),
                    replacing = { listOf(onboarding(it.goal.id.toString(), tailor).replacing(it)) },
                    refuse = { it.answerRefusal(clock.instant()) },
                    shows = ShownFailure.AnswersNotSent,
                ) { api.answer(it, goalId, input, tailor) }
            } ?: WriteOutcome.Failed
        }

    val generationRuns =
        cache.keyed<String, GoalGenerationRun>(Audience.SignedIn, setOf(DataDomain.Goals)) { session, goalId ->
            session?.let { api.goalGenerationRun(it, goalId) }
        }

    suspend fun writeGoal(goalId: String) = request { api.writeGoal(it, goalId) }

    suspend fun releaseConfirmedSetup(
        draftId: String,
        goalIds: List<String>,
    ) = write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel, DataDomain.Allowance)) { session ->
        api.releaseConfirmedSetup(session, draftId, ReleaseConfirmedSetupInput(goalIds.map(UUID::fromString)))
    }

    /** Archives what this onboarding made, so the learner starts over from their words. */
    suspend fun startOver(goalIds: List<String>) =
        write(setOf(DataDomain.Goals, DataDomain.LearningProfile, DataDomain.LearnerModel, DataDomain.Allowance)) { session ->
            coroutineScope { goalIds.map { async { api.archive(session, it) } }.awaitAll() }
            Unit
        }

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
        guest: Boolean = false,
    ): WriteOutcome<AttachedSource> {
        val sent = if (file.isPhoto) withContext(Dispatchers.IO) { file.shrunkPhoto() } else file
        // The upload token refuses a guest's bigger file anyway; saying so first spares the upload.
        if (guest && (sent.size ?: 0) > GUEST_MAX_UPLOAD_BYTES) return WriteOutcome.Refused(Refusal.GuestBound(SIZE_BOUND))
        if ((sent.size ?: 0) > MAX_UPLOAD_BYTES || (sent.mimeType != null && sent.mimeType !in UPLOAD_CONTENT_TYPES)) {
            return WriteOutcome.Refused(Refusal.Unsupported)
        }
        return attach { session ->
            val extension =
                UPLOAD_EXTENSION
                    .find(sent.name.trim())
                    ?.value
                    ?.lowercase()
                    .orEmpty()
            val pathname = "sources/${session.accountId}/${UUID.randomUUID()}$extension"
            api.uploadFile(session, pathname, sent)
            api.attach(
                session,
                CreateUploadRequest.CreateUploadRequestFileValue(
                    CreateUploadRequestFile(
                        language = language,
                        kind = CreateUploadRequestFile.Kind.FILE,
                        pathname = pathname,
                        goalId = goalId,
                        fileName = sent.name,
                    ),
                ),
            )
        }
    }

    suspend fun askMaterial(
        question: String,
        sourceIds: List<String>,
        language: String,
    ): WriteOutcome<MaterialQuestionAnswer> =
        request(setOf(DataDomain.Allowance)) {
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
    private suspend fun attach(upload: suspend (AuthenticatedSession) -> Source): WriteOutcome<AttachedSource> {
        // A company's box takes a visitor's material, so adding it starts their guest as sending would.
        startAsGuest()?.let { return it }
        return when (val outcome = write(setOf(DataDomain.Allowance), replacing = ::replacingSource, write = upload)) {
            is WriteOutcome.Done -> {
                WriteOutcome.Done(outcome.value.attached())
            }

            is WriteOutcome.Refused -> {
                outcome
            }

            WriteOutcome.Failed -> {
                // Registration can spend the upload before its response is lost.
                cache.invalidate(setOf(DataDomain.Allowance))
                WriteOutcome.Failed
            }

            WriteOutcome.Obsolete -> {
                WriteOutcome.Obsolete
            }
        }
    }

    private fun replacingDraft(draft: PathOnboardingDraft) = listOf(drafts[draft.id.toString()].replacing(draft))

    private fun replacingSource(source: Source) = listOf(sources[source.id.toString()].replacing(source))

    private suspend fun <T> write(
        invalidating: Set<DataDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        refuse: (ApiException) -> Refusal? = { it.refusal(clock.instant()) },
        shows: ShownFailure = ShownFailure.ChangeNotSaved,
        write: suspend (AuthenticatedSession) -> T,
    ): WriteOutcome<T> = cache.save { request(invalidating, replacing, refuse, shows, write) }

    private suspend fun <T> request(
        invalidating: Set<DataDomain> = emptySet(),
        replacing: (T) -> List<Replacement> = { emptyList() },
        refuse: (ApiException) -> Refusal? = { it.refusal(clock.instant()) },
        shows: ShownFailure = ShownFailure.ChangeNotSaved,
        write: suspend (AuthenticatedSession) -> T,
    ): WriteOutcome<T> = cache.outcome(invalidating, replacing, refuse, shows, write)

    val placements =
        cache.keyed<String, Placement>(
            Audience.SignedIn,
            setOf(DataDomain.Goals, DataDomain.LearnerModel),
            needs = { requireAskable(listOfNotNull(it.next), it.trueFalseLabels) },
        ) { session, goalId -> session?.let { api.placement(it, goalId) } }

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
            shows = ShownFailure.AnswersNotSent,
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
        request(setOf(DataDomain.Goals), replacing = { listOf(placements[goalId].replacing(it)) }) {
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

    suspend fun prepareLevelTest(goalId: String) = request { api.prepareLevelTest(it, goalId) }

    /** Opens the level test, or answers with the one already open. */
    suspend fun startLevelTest(goalId: String) =
        request(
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
    ) = write(
        setOf(DataDomain.LearnerModel),
        replacing = { listOf(levelTest(goalId, attemptId).replacing(it)) },
        shows = ShownFailure.AnswersNotSent,
    ) {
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
}

/** [AppCache.request], with what the learner's plan or the server's pace refused as its own outcome. */
internal suspend fun <T> AppCache.outcome(
    invalidating: Set<DataDomain> = emptySet(),
    replacing: (T) -> List<Replacement> = { emptyList() },
    refuse: (ApiException) -> Refusal? = { it.refusal(Instant.now()) },
    shows: ShownFailure = ShownFailure.ChangeNotSaved,
    write: suspend (AuthenticatedSession) -> T,
): WriteOutcome<T> {
    val result =
        request<WriteOutcome<T>>(
            invalidating = invalidating,
            shows = shows,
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

/** The attempt a level test taken from the plan reads by; null for onboarding's. */
val LanguageLevelTest.attemptId: UUID?
    get() =
        when (this) {
            is LanguageLevelTest.LanguageLevelTestUnknownValue -> null
            is LanguageLevelTest.LanguageLevelTestPreparingValue -> value.attemptId
            is LanguageLevelTest.LanguageLevelTestReadyValue -> value.attemptId
        }

/** A language goal's level test taken from the plan. */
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

/** A guest's upload refused whole names the bound it's past. */
@Serializable
private class GuestBoundDetails(
    val bound: String? = null,
)

private const val SIZE_BOUND = "size"

@Serializable
private class LimitDetails(
    val limit: UsageLimit,
)

/** Past this, an onboarding answer that hasn't come back says it didn't save instead of spinning: the API answers in about 3 s at worst. */
val ANSWER_DEADLINE = 15.seconds

/**
 * Sending these again can't change the answer, so they're refusals; a lost request, a sign-in that ended and "slow
 * down" go out again. A refusal the API doesn't name is reported: the app sent an answer the API can't take.
 */
private fun ApiException.answerRefusal(receivedAt: Instant): Refusal? =
    refusal(receivedAt)?.takeUnless { it == Refusal.SlowDown }
        ?: Refusal.Unsupported
            .takeIf { status?.let { it in 400..499 && it != 401 && it != 429 } == true }
            ?.also { ShownFailures.report(ShownFailure.AnswersNotSent, this) }

/** Usage limits nest the limit under `details.limit`; goal limits send it as `details`; any other 429 asks to slow down. */
internal fun ApiException.refusal(receivedAt: Instant): Refusal? =
    when (code) {
        "SIGN_UP_REQUIRED", "ACCOUNT_REQUIRED" -> {
            details?.decode<GuestBoundDetails>()?.bound?.let(Refusal::GuestBound) ?: Refusal.SignUpRequired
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

data class CourseStarted(
    val goalId: String,
    val inSetup: Boolean,
    /** The new goal's lesson 1 when it's written: it opens at once. */
    val readyLessonId: String? = null,
    /** The onboarding missions starting it finished, played over where it opens. */
    val missions: OnboardingMissions? = null,
)

data class PlanLinkStarted(
    val goalId: String,
    /** False for the goal the learner already has from this plan. */
    val isNew: Boolean,
    val missions: OnboardingMissions? = null,
)

/** A quick test sends `level: null`, which differs from leaving the level for the setup to ask. */
internal fun courseStartBody(
    chapterId: String?,
    level: LevelChoice?,
    language: String,
    timeZone: String,
) = buildJsonObject {
    chapterId?.let { put("chapterId", it) }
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
