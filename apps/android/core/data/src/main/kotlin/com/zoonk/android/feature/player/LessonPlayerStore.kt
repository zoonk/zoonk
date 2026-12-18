package com.zoonk.android.feature.player

import com.zoonk.android.data.ApiClients
import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.Audience
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.perform
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.maps.BaseMaps
import com.zoonk.android.feature.maps.prepareFor
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.Situation
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.model.toLessonLoad
import com.zoonk.android.ui.components.Limit
import com.zoonk.api.ApiJson
import com.zoonk.api.models.AnswerExplanationRequest
import com.zoonk.api.models.KeepSituationRunInput
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonClockResult
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.LessonOrderInput
import com.zoonk.api.models.LessonPlaceInput
import com.zoonk.api.models.LessonReadiness
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LessonStepCheckResult
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.LibraryLessonStartInput
import com.zoonk.api.models.SaveExplorationInput
import com.zoonk.api.models.SaveSituationRuleInput
import com.zoonk.api.models.SituationCarriedWorld
import com.zoonk.api.models.SituationCarriedWorldPendingInner
import com.zoonk.api.models.SituationWorld
import com.zoonk.api.models.SpokenAnswerGrade
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.encodeToJsonElement
import kotlinx.serialization.json.put
import java.time.ZoneId
import java.util.UUID

sealed interface LessonStart {
    data class Started(
        val run: LibraryLessonRun,
    ) : LessonStart
}

/** The public API's lesson operations, as the player calls them. */
interface LessonPlayerApi {
    suspend fun changeOrder(
        session: AuthenticatedSession,
        goal: UUID,
        input: LessonOrderInput,
    )

    suspend fun saveRule(
        session: AuthenticatedSession,
        goal: UUID,
        input: SaveSituationRuleInput,
    ): SituationWorld

    suspend fun saveRun(
        session: AuthenticatedSession,
        goal: UUID,
        input: KeepSituationRunInput,
        carry: Boolean,
    ): SituationWorld?

    suspend fun lesson(
        session: AuthenticatedSession?,
        lessonId: String,
    ): LessonLoad

    suspend fun challengeTeam(
        session: AuthenticatedSession,
        lessonId: String,
    ): List<String>

    /** [goalId] is the learner's goal whose wait this lesson was tried from: it counts for that goal. */
    suspend fun start(
        session: AuthenticatedSession,
        lessonId: String,
        studySessionId: String?,
        runId: String?,
        goalId: String? = null,
    ): LessonStart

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

    /** A spoken screen's take, graded by the server. */
    suspend fun speak(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
        studySessionId: String?,
    ): SpokenAnswerGrade

    /** [unplayableStepIds]: the screens this app couldn't show, which the learner passed with Continue. */
    suspend fun complete(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
        skippedWritingStepIds: List<String>,
        unplayableStepIds: List<String>,
        orderOverride: kotlinx.serialization.json.JsonElement?,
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
    override suspend fun lesson(
        session: AuthenticatedSession?,
        lessonId: String,
    ): LessonLoad {
        val clients = api.clients(session)
        val response = perform { clients.libraryLessons.getLibraryLesson(UUID.fromString(lessonId)) }
        val load = maps.prepareFor(response).toLessonLoad()
        if (load !is LessonLoad.Ready || session == null) return load

        val steps = load.lesson.steps
        val simulations = steps.filter { it.content is StepContent.Simulation }
        val linked =
            steps.any { step ->
                when (val part = step.content) {
                    is StepContent.Explanation -> part.content.explains != null
                    is StepContent.WorkedExample -> part.content.explains != null
                    else -> false
                }
            }
        if (simulations.isEmpty() && !linked) return load

        val order = perform { clients.profile.getLessonOrder() }
        val goal = order.goalId
        val lesson = load.lesson.copy(order = order)
        if (goal == null || simulations.isEmpty()) return LessonLoad.Ready(lesson)

        val learner = clients.learner
        val ids = simulations.joinToString(",") { it.id }
        return coroutineScope {
            val kept = async { perform { learner.listExplorations(goal, ids) }.explorations.associateBy { it.stepId.toString() } }
            val worlds = perform { learner.listSituationWorlds(goal) }.worlds.associateBy { it.worldId }
            val saved = kept.await()
            val restored =
                steps.map { step ->
                    val simulation = step.content as? StepContent.Simulation ?: return@map step
                    val worldId =
                        simulation.content.situation.world
                            ?.id
                    val world = worlds[worldId]
                    val carried = world?.lessonStart(lessonId)
                    val choices =
                        saved[step.id]
                            ?.propertyValues
                            ?.get("choices")
                            ?.let {
                                runCatching { ApiJson.decodeFromJsonElement<List<Situation.Choice>>(it) }.getOrNull()
                            }.orEmpty()
                    step.copy(
                        content =
                            simulation.copy(
                                carried = carried,
                                saved = choices,
                                world = world,
                                canSaveRule = worldId != null,
                            ),
                    )
                }
            LessonLoad.Ready(lesson.copy(steps = restored))
        }
    }

    override suspend fun changeOrder(
        session: AuthenticatedSession,
        goal: UUID,
        input: LessonOrderInput,
    ) {
        perform { api.clients(session).profile.setGoalLessonOrder(goal, input) }
    }

    override suspend fun saveRule(
        session: AuthenticatedSession,
        goal: UUID,
        input: SaveSituationRuleInput,
    ) = perform { api.clients(session).learner.saveSituationRule(goal, input) }

    override suspend fun saveRun(
        session: AuthenticatedSession,
        goal: UUID,
        input: KeepSituationRunInput,
        carry: Boolean,
    ): SituationWorld? {
        val learner = api.clients(session).learner
        val values = mapOf("choices" to ApiJson.encodeToJsonElement(input.choices))
        perform { learner.saveExploration(goal, SaveExplorationInput(input.stepId, values)) }
        return if (carry) perform { learner.keepSituationRun(goal, input) } else null
    }

    override suspend fun challengeTeam(
        session: AuthenticatedSession,
        lessonId: String,
    ) = perform { api.clients(session).libraryLessons.getChallengeTeam(UUID.fromString(lessonId)) }.members.map { it.name }

    override suspend fun start(
        session: AuthenticatedSession,
        lessonId: String,
        studySessionId: String?,
        runId: String?,
        goalId: String?,
    ): LessonStart {
        val response =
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
        return LessonStart.Started(response)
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
    ) = perform {
        api.streamingClients(session).language.createSpokenAnswer(
            stepId = UUID.fromString(stepId),
            durationMs = recording.durationMs,
            audio = recording.part(),
            micStartupMs = recording.micStartupMs,
            attemptId = recording.attemptId,
            studySessionId = studySessionId?.let(UUID::fromString),
            timeZone = timeZone(),
        )
    }

    override suspend fun complete(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
        skippedWritingStepIds: List<String>,
        unplayableStepIds: List<String>,
        orderOverride: kotlinx.serialization.json.JsonElement?,
    ) = perform {
        api.clients(session).libraryLessons.createLibraryLessonCompletion(
            UUID.fromString(lessonId),
            buildJsonObject {
                put("runId", runId)
                put("timeZone", timeZone())
                if (skippedWritingStepIds.isNotEmpty()) {
                    put("skippedWritingStepIds", JsonArray(skippedWritingStepIds.map(::JsonPrimitive)))
                }
                if (unplayableStepIds.isNotEmpty()) put("unplayableStepIds", JsonArray(unplayableStepIds.map(::JsonPrimitive)))
                if (orderOverride != null) put("orderOverride", orderOverride)
            },
        )
    }

    override suspend fun dismissPlacementOffer(
        session: AuthenticatedSession,
        lessonId: String,
        runId: String,
    ) = perform {
        api.clients(session).libraryLessons.createLibraryLessonCompletion(
            UUID.fromString(lessonId),
            buildJsonObject {
                put("runId", runId)
                put("dismissPlacementOffer", true)
                put("timeZone", timeZone())
            },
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
) {
    val places = LessonPlaceSaves(api, cache)

    // A language lesson leaves out what the learner's goals for that language skip, and its field versions
    // follow the plan it's in, or the active goal's plan for one in none, so it follows their goals and active goal.
    private val lessons =
        cache.keyed<String, LessonLoad>(Audience.Viewer, setOf(DataDomain.Goals, DataDomain.LearningProfile)) { session, id ->
            api.lesson(session, id)
        }

    // A case's team follows the plan its lesson is in, like the lesson's field versions.
    private val teams =
        cache.keyed<String, List<String>>(Audience.SignedIn, setOf(DataDomain.Goals, DataDomain.LearningProfile)) { session, id ->
            session?.let { api.challengeTeam(it, id) }
        }

    // A line is built from the facts the learner shared and their goal, so it follows them.
    private val exampleLines =
        cache.keyed<String, String>(
            Audience.SignedIn,
            setOf(DataDomain.Memory, DataDomain.Goals, DataDomain.LearningProfile),
        ) { session, stepId ->
            session?.let { api.exampleLine(it, stepId) }
        }

    fun lesson(id: String) = lessons[id]

    /** The learner's own example on an explanation screen; empty when none fits or none is written yet. */
    fun exampleLine(stepId: String) = exampleLines[stepId]

    /** The colleagues' names a challenge's `{{slot}}`s stand for, in slot order. */
    fun challengeTeam(lessonId: String) = teams[lessonId]
}

internal fun SituationWorld.lessonStart(lessonId: String): SituationCarriedWorld? {
    decisions.firstOrNull { it.lessonId.toString() == lessonId }?.let { return it.start }
    if (decisions.isEmpty()) return null
    return SituationCarriedWorld(
        pending = pending.map { SituationCarriedWorldPendingInner(it.amount, it.count, it.record, it.remaining) },
        propertyValues = propertyValues.associate { it.quantity to it.value },
    )
}

fun timeZone(): String = ZoneId.systemDefault().id

/** The API's refusals main's access screens tell apart; null for anything worth retrying. */
fun ApiException.toLessonRefusal(): LessonRefusal? =
    when {
        error == ApiError.NotFound -> LessonRefusal.NotFound
        else -> Limit.of(this)?.let(LessonRefusal::Limited)
    }
