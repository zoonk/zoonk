package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.Replacement
import com.zoonk.android.data.Resource
import com.zoonk.android.data.perform
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.shrunkPhoto
import com.zoonk.android.feature.onboarding.uploadPrivateFile
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.toLessonLoad
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.models.AnswerExplanationRequest
import com.zoonk.api.models.AppliedFigure
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonClockResult
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonCompletionInput
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.LibraryLessonStartInput
import com.zoonk.api.models.SketchUpload
import com.zoonk.api.models.SpokenAnswerGrade
import com.zoonk.api.models.TeachingChange
import com.zoonk.api.models.TeachingChangeDecision
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

/** The public API's lesson operations, as the player calls them. */
interface LessonPlayerApi {
    suspend fun uploadSketch(
        session: AuthenticatedSession,
        file: PickedFile,
        sketch: SketchUpload,
    ): String? = null

    suspend fun lesson(
        session: AuthenticatedSession?,
        lessonId: String,
    ): LessonLoad

    /** [goalId] is the learner's goal whose wait this lesson was tried from: it counts for that goal. */
    suspend fun start(
        session: AuthenticatedSession,
        lessonId: String,
        studySessionId: String?,
        runId: String?,
        goalId: String? = null,
    ): LibraryLessonRun

    suspend fun check(
        session: AuthenticatedSession,
        stepId: String,
        input: LessonStepCheckInput,
    ): LessonStepCheckResult

    suspend fun place(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
    )

    suspend fun clock(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonClockInput,
    ): LessonClockResult

    /** "Explain my answer" on a wrong typed answer: only on the learner's tap, since it may run AI. */
    suspend fun explainAnswer(
        session: AuthenticatedSession,
        stepId: String,
        answer: String,
    ): String

    /**
     * A spoken screen's take, graded by the server. [usedHelp]: whether a line from memory was shown first; null for any other.
     * [openedRunId]: the run of the lesson this screen opens, for a screen of an earlier one; null for the lesson's own.
     */
    suspend fun speak(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        studySessionId: String?,
        usedHelp: Boolean? = null,
        openedRunId: UUID? = null,
    ): SpokenAnswerGrade

    /** [unplayableStepIds]: the screens this app couldn't show, which the learner passed with Continue. */
    suspend fun complete(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
        skippedWritingStepIds: List<String>,
        unplayableStepIds: List<String>,
    ): LibraryLessonCompletion

    /** "Not now" on the lesson end's offer to check the learner's level, sent with the run it ended. */
    suspend fun dismissPlacementOffer(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
    ): LibraryLessonCompletion

    suspend fun readiness(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonReadiness

    /** Writes the lesson now: it runs AI, so only on the learner's tap. */
    suspend fun write(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonGeneration

    /** Null outside a public chapter. */
    suspend fun fit(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonFit?

    /** The learner's saved example on an explanation screen; null when none fits. Reading never writes one. */
    suspend fun exampleLine(
        session: AuthenticatedSession,
        stepId: String,
    ): String?

    /** Writes the lesson's example lines, every screen's in one call: it runs AI, so only from the learner's move. */
    suspend fun writeExampleLines(
        session: AuthenticatedSession,
        stepId: String,
    )
}

class LiveLessonPlayerApi(
    private val api: ApiClients,
    private val maps: BaseMaps,
) : LessonPlayerApi {
    override suspend fun uploadSketch(
        session: AuthenticatedSession,
        file: PickedFile,
        sketch: SketchUpload,
    ): String {
        val path = "sources/${session.accountId}/sketch-${UUID.randomUUID()}.jpg"
        val jpeg = withContext(Dispatchers.IO) { file.shrunkPhoto(sketch = true) }
        require(jpeg.mimeType == "image/jpeg")
        api.uploadPrivateFile(session, path, jpeg, sketch)
        return path
    }

    override suspend fun lesson(
        session: AuthenticatedSession?,
        lessonId: String,
    ) = maps.prepareFor(perform { api.clients(session).libraryLessons.getLibraryLesson(UUID.fromString(lessonId)) }).toLessonLoad()

    override suspend fun start(
        session: AuthenticatedSession,
        lessonId: String,
        studySessionId: String?,
        runId: String?,
        goalId: String?,
    ): LibraryLessonRun =
        perform {
            api.clients(session).libraryLessons.createLibraryLessonStart(
                UUID.fromString(lessonId),
                LibraryLessonStartInput(
                    goalId = goalId?.let(UUID::fromString),
                    runId = runId?.let(UUID::fromString),
                    studySessionId = studySessionId?.let(UUID::fromString),
                    timeZone = timeZone(),
                ),
            )
        }

    override suspend fun check(
        session: AuthenticatedSession,
        stepId: String,
        input: LessonStepCheckInput,
    ) = perform { api.streamingClients(session).libraryLessons.createStepCheck(UUID.fromString(stepId), input) }

    override suspend fun place(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonPlaceInput,
    ) {
        perform { api.clients(session).libraryLessons.updateLibraryLessonPlace(UUID.fromString(lessonId), input) }
    }

    override suspend fun clock(
        session: AuthenticatedSession,
        lessonId: String,
        input: LessonClockInput,
    ) = perform { api.clients(session).libraryLessons.updateLibraryLessonClock(UUID.fromString(lessonId), input) }

    override suspend fun explainAnswer(
        session: AuthenticatedSession,
        stepId: String,
        answer: String,
    ) = perform {
        api.streamingClients(session).libraryLessons.createStepAnswerExplanation(UUID.fromString(stepId), AnswerExplanationRequest(answer))
    }.explanation

    override suspend fun speak(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        studySessionId: String?,
        usedHelp: Boolean?,
        openedRunId: UUID?,
    ) = perform {
        api.streamingClients(session).language.createSpokenAnswer(
            stepId = UUID.fromString(stepId),
            durationMs = recording.durationMs,
            audio = recording.part(),
            micStartupMs = recording.micStartupMs,
            attemptId = recording.attemptId,
            studySessionId = studySessionId?.let(UUID::fromString),
            timeZone = timeZone(),
            usedHelp = usedHelp?.toString(),
            runId = openedRunId,
        )
    }

    override suspend fun complete(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
        skippedWritingStepIds: List<String>,
        unplayableStepIds: List<String>,
    ) = perform {
        api.clients(session).libraryLessons.createLibraryLessonCompletion(
            UUID.fromString(lessonId),
            LibraryLessonCompletionInput(
                runId = UUID.fromString(runId),
                skippedWritingStepIds = skippedWritingStepIds.map(UUID::fromString).takeIf { it.isNotEmpty() },
                unplayableStepIds = unplayableStepIds.map(UUID::fromString).takeIf { it.isNotEmpty() },
                timeZone = timeZone(),
            ),
        )
    }

    override suspend fun dismissPlacementOffer(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
    ) = perform {
        api.clients(session).libraryLessons.createLibraryLessonCompletion(
            UUID.fromString(lessonId),
            LibraryLessonCompletionInput(runId = UUID.fromString(runId), dismissPlacementOffer = true, timeZone = timeZone()),
        )
    }

    override suspend fun readiness(
        session: AuthenticatedSession,
        lessonId: String,
    ) = perform { api.clients(session).contentGeneration.getLibraryLessonReadiness(UUID.fromString(lessonId)) }

    override suspend fun write(
        session: AuthenticatedSession,
        lessonId: String,
    ) = perform { api.clients(session).contentGeneration.createLibraryLessonGeneration(UUID.fromString(lessonId)) }

    override suspend fun fit(
        session: AuthenticatedSession,
        lessonId: String,
    ): LessonFit? =
        try {
            perform { api.clients(session).libraryLessons.getLibraryLessonFit(UUID.fromString(lessonId)) }
        } catch (e: ApiException) {
            if (e.error == ApiError.NotFound) null else throw e
        }

    override suspend fun exampleLine(
        session: AuthenticatedSession,
        stepId: String,
    ) = perform { api.clients(session).lessons.getCurrentUserStepExampleLine(UUID.fromString(stepId)) }.line

    override suspend fun writeExampleLines(
        session: AuthenticatedSession,
        stepId: String,
    ) {
        perform { api.streamingClients(session).lessons.requestCurrentUserStepExampleLine(UUID.fromString(stepId)) }
    }
}

/** Lessons by id, kept across opening and closing the player; each read follows the session. */
class LessonPlayerStore(
    val api: LessonPlayerApi,
    cache: AppCache,
    private val today: () -> LocalDate = LocalDate::now,
) {
    val places = LessonPlaceSaves(api, cache, onLate = { lesson(it).invalidate() })

    // A language lesson leaves out what the learner's goals for that language skip, read from their active
    // goal's plan, so it follows their goals and active goal.
    private val lessons =
        cache.keyed<String, LessonLoad>(Audience.Viewer, setOf(DataDomain.Goals, DataDomain.LearningProfile)) { session, id ->
            api.lesson(session, id)
        }

    // A line is built from the facts the learner shared and their goal, so it follows them.
    private val exampleLines =
        cache.keyed<String, String>(
            Audience.SignedIn,
            setOf(DataDomain.Memory, DataDomain.Goals, DataDomain.LearningProfile),
        ) { session, stepId ->
            session?.let { api.exampleLine(it, stepId) }
        }

    private var readOn = today()

    /** A new day brings other words back, so what was read on an earlier one is read again; a lesson on screen goes on as it is. */
    fun lesson(id: String): Resource<LessonLoad> {
        val day = today()
        if (day != readOn) {
            readOn = day
            lessons.invalidate(rereadsWhileShown = false) { true }
        }
        return lessons[id]
    }

    /** The learner answered [stepId], a screen the lesson opened with: coming back to the lesson doesn't ask it again. */
    fun openerAnswered(
        lessonId: String,
        stepId: String,
    ) = lesson(lessonId).update { load ->
        if (load is LessonLoad.Ready) {
            load.copy(lesson = load.lesson.copy(openers = load.lesson.openers.filterNot { it.id == stepId }))
        } else {
            load
        }
    }

    fun replacingDrawing(
        lessonId: String,
        stepId: String,
        decision: TeachingChangeDecision,
    ): Replacement? {
        val resource = lesson(lessonId)
        val current = resource.state.value.value as? LessonLoad.Ready ?: return null
        val lesson = current.lesson
        val change = decision.change
        val updated =
            if (change.status == TeachingChange.Status.APPLIED) {
                val figure = decision.figure?.content?.let { AppliedFigure(change.id, it, UUID.fromString(stepId)) }
                lesson.copy(
                    appliedFigures =
                        listOfNotNull(figure) + lesson.appliedFigures.filter { it.stepId.toString() == stepId && it.changeId != change.id },
                    pendingChangeId = change.id,
                )
            } else {
                lesson.copy(
                    appliedFigures = lesson.appliedFigures.filterNot { it.changeId == change.id },
                    pendingChangeId =
                        lesson.pendingChangeId?.takeUnless {
                            it ==
                                change.id
                        },
                )
            }
        return Replacement(resource) {
            resource.replace(current.copy(lesson = updated))
            if (change.status == TeachingChange.Status.UNDONE) resource.invalidate()
        }
    }

    /** The learner's own example on an explanation screen; empty when none fits or none is written yet. */
    fun exampleLine(stepId: String) = exampleLines[stepId]
}

fun timeZone(): String = ZoneId.systemDefault().id

/** The API's refusals main's access screens tell apart; null for anything worth retrying. */
fun ApiException.toLessonRefusal(): LessonRefusal? =
    when {
        error == ApiError.NotFound -> LessonRefusal.NotFound
        else -> Limit.of(this)?.let(LessonRefusal::Limited)
    }
