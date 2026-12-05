package com.zoonk.android.feature.session

import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DataDomain
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.recode
import com.zoonk.android.feature.player.LessonWriting
import com.zoonk.android.feature.player.SessionSteps
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.toNotWritten
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.ApiRequestJson
import com.zoonk.api.models.LessonGeneration
import com.zoonk.api.models.LibraryLessonStartInputOpening
import com.zoonk.api.models.OpenStudyDayRequest
import com.zoonk.api.models.OpenStudyDayTarget
import com.zoonk.api.models.OpenStudyDayTargetNext
import com.zoonk.api.models.OpenStudyDayTargetNextShown
import com.zoonk.api.models.OpenStudyDayTargetRef
import com.zoonk.api.models.OpenedStudyDay
import com.zoonk.api.models.StudyBlock
import com.zoonk.api.models.StudyBlockOpening
import com.zoonk.api.models.StudyBlockOpeningBlock
import com.zoonk.api.models.StudyBlockOpeningInput
import com.zoonk.api.models.StudyBlockOpeningMission
import com.zoonk.api.models.StudyBlockOpeningNext
import com.zoonk.api.models.StudyBlockOpeningTarget
import com.zoonk.api.models.StudyBlockOpeningUnwrittenLesson
import com.zoonk.api.models.StudyBlockSkipInput
import com.zoonk.api.models.StudyBlockSkipResult
import com.zoonk.api.models.StudyBlockSkipTargetRefRefFlags
import com.zoonk.api.models.StudyCheckpoint
import com.zoonk.api.models.StudyCheckpointRef
import com.zoonk.api.models.StudyCompletionStory
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.StudySessionSummary
import com.zoonk.api.models.StudySessionSummaryVisitInput
import kotlinx.datetime.LocalDate
import java.util.UUID
import com.zoonk.api.models.LibraryLessonStartInputOpening.LibraryLessonStartInputOpeningDayValue as DayOpening
import com.zoonk.api.models.LibraryLessonStartInputOpening.StudyBlockOpeningInputValue as BlockOpening
import com.zoonk.api.models.LibraryLessonStartInputOpeningDay as DayOpeningInput

/** The study reads, and the writes a tap makes; nothing here starts AI work. */
interface StudyApi {
    suspend fun setBlockSkipped(
        session: AuthenticatedSession,
        goalId: UUID,
        body: StudyBlockSkipInput,
    ): StudyBlockSkipResult

    suspend fun openDay(
        session: AuthenticatedSession,
        goalId: UUID,
        body: OpenStudyDayRequest,
    ): OpenedStudyDay

    /** Where a block of a saved day opens; the server starts it when its screen doesn't. */
    suspend fun openBlock(
        session: AuthenticatedSession,
        target: StudyBlockOpeningTarget,
        timeZone: String,
    ): StudyBlockOpening

    suspend fun session(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudySession

    suspend fun blockStory(
        session: AuthenticatedSession,
        sessionId: UUID,
        blockId: UUID,
    ): StudyCompletionStory

    suspend fun summary(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudySessionSummary

    /** [kind] is the summary on screen: an early stop and the finished day each claim their own visit. */
    suspend fun recordSummaryVisit(
        session: AuthenticatedSession,
        sessionId: UUID,
        visitId: UUID,
        kind: StudySessionSummaryVisitInput.Kind,
    ): Boolean

    /** A "10 more minutes" block after the day's session; null when its day is over, so the time goes to today's. */
    suspend fun addExtraBlock(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    ): StudyBlock?

    /** Moves the lessons left to catch up into today. */
    suspend fun catchUp(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    )

    suspend fun stop(
        session: AuthenticatedSession,
        sessionId: UUID,
        timeZone: String,
    )

    /** Opening a written block is its start: its essay opens past it ([com.zoonk.android.feature.essay.startRoute]). */
    suspend fun startWriting(
        session: AuthenticatedSession,
        blockId: UUID,
    ): AppRoute.Essay
}

/**
 * Opens what the learner chose where the server says it opens, saving the day first when it isn't
 * yet. A null route means nothing opened (the day changed meanwhile): the screen reads it again so
 * the learner sees the change first.
 */
class StudyOpener(
    private val api: StudyApi,
    private val writeLesson: suspend (AuthenticatedSession, String) -> LessonGeneration,
    private val cache: AppCache,
    private val timeZone: () -> String,
) : SessionSteps {
    private val refusals = mutableMapOf<UUID, LessonWriting>()

    /** Why the API wouldn't write the lesson a tap asked for on this block, for the session's step to say. */
    fun notWritten(blockId: UUID): LessonWriting? = refusals[blockId]

    /** [next] is Continue on the step the learner saw as next; otherwise the tap opens that step. */
    suspend fun open(
        day: DayView,
        step: DayStep,
        next: Boolean,
        goalId: UUID,
    ): MutationResult<AppRoute?> {
        if (step.opensInPlayer && step.lessonId != null) {
            val opening =
                if (day.sessionId != null && step.id != null) {
                    BlockOpening(StudyBlockOpeningInput(blockTarget(step.id), timeZone()))
                } else {
                    val body = openDayBody(day.localDate, step, false, timeZone())
                    DayOpening(
                        DayOpeningInput(day.goalId ?: goalId, body.shownDate, target = body.target, timeZone = timeZone()),
                    )
                }
            return MutationResult.Done(lessonRoute(step.lessonId, day.sessionId, step.id, day.localDate, opening))
        }
        return cache.mutate(invalidating = OPENING) { session ->
            val sessionId = day.sessionId
            val blockId = step.id
            if (sessionId != null && blockId != null) {
                follow(session, openBlock(session, if (next) nextTarget(sessionId, blockId) else blockTarget(blockId)))
            } else {
                val opened = retryingOnce { api.openDay(session, day.goalId ?: goalId, openDayBody(day.localDate, step, next, timeZone())) }
                opened.opening?.let { follow(session, it) }
            }
        }
    }

    suspend fun openRow(
        day: DayView,
        step: DayStep,
        goalId: UUID,
        next: Boolean = false,
    ): MutationResult<AppRoute?> =
        day.introTo(step, goalId)?.let { MutationResult.Done(it) }
            ?: open(day, step, next, goalId)

    /** A block a mission card or a buddy answer links, which opens only while it's still free to start. */
    suspend fun openMission(blockId: UUID): MutationResult<AppRoute?> =
        cache.mutate(invalidating = OPENING) { session ->
            val target = StudyBlockOpeningTarget.MissionWrapper(StudyBlockOpeningMission(blockId, StudyBlockOpeningMission.Kind.MISSION))
            follow(session, openBlock(session, target))
        }

    override suspend fun continueSession(sessionId: UUID): MutationResult<AppRoute> =
        cache.mutate(invalidating = OPENING) { session ->
            val target = StudyBlockOpeningTarget.NextWrapper(StudyBlockOpeningNext(StudyBlockOpeningNext.Kind.NEXT, sessionId))
            follow(session, openBlock(session, target)) ?: AppRoute.Today
        }

    suspend fun startShownBlock(
        sessionId: UUID,
        localDate: LocalDate,
        block: StudyBlock,
    ): MutationResult<AppRoute> {
        val lessonId = block.lessonId
        if (block.opensInPlayer && lessonId != null) {
            val opening = BlockOpening(StudyBlockOpeningInput(blockTarget(block.id), timeZone()))
            return MutationResult.Done(lessonRoute(lessonId, sessionId, block.id, localDate, opening))
        }
        return cache.mutate(invalidating = OPENING) { session ->
            follow(session, openBlock(session, blockTarget(block.id))) ?: AppRoute.Today
        }
    }

    /** Stop for today and open the session's end-of-study flow. */
    override suspend fun stop(sessionId: UUID): MutationResult<AppRoute> =
        cache.mutate(invalidating = STOPPING) { session ->
            api.stop(session, sessionId, timeZone())
            AppRoute.Session(sessionId = sessionId.toString(), stopped = true)
        }

    /** Saves an unopened day first, keeping it even with nothing in it. */
    suspend fun addExtraTime(
        day: DayView,
        goalId: UUID,
    ): MutationResult<AppRoute?> =
        cache.mutate(invalidating = OPENING) { session ->
            val sessionId = day.sessionId ?: keep(session, day, goalId)
            val added = api.addExtraBlock(session, sessionId, timeZone())
            when {
                added == null -> AppRoute.Today
                added.maps != null -> AppRoute.QuestionBlock(sessionId.toString(), added.id.toString())
                else -> follow(session, openBlock(session, blockTarget(added.id)))
            }
        }

    /** Saves an unopened day first, keeping it even with nothing in it. */
    suspend fun catchUp(
        day: DayView,
        goalId: UUID,
    ): MutationResult<Unit> =
        cache.mutate(invalidating = setOf(DataDomain.Goals, DataDomain.UserSession)) { session ->
            api.catchUp(session, day.sessionId ?: keep(session, day, goalId), timeZone())
        }

    private suspend fun keep(
        session: AuthenticatedSession,
        day: DayView,
        goalId: UUID,
    ): UUID =
        retryingOnce { api.openDay(session, day.goalId ?: goalId, openDayBody(day.localDate, null, next = false, timeZone())) }.sessionId

    private suspend fun openBlock(
        session: AuthenticatedSession,
        target: StudyBlockOpeningTarget,
    ): StudyBlockOpening = retryingOnce { api.openBlock(session, target, timeZone()) }

    private suspend fun follow(
        session: AuthenticatedSession,
        opening: StudyBlockOpening,
    ): AppRoute? =
        when (opening) {
            is StudyBlockOpening.StudyBlockOpeningUnwrittenLessonValue -> unwritten(session, opening.value)
            is StudyBlockOpening.StudyBlockOpeningEssayValue -> api.startWriting(session, opening.value.blockId)
            else -> opening.route()
        }

    /**
     * Main's `useOpenUnwrittenLesson`: the tap asks once for the lesson, and the session waits on the
     * block while it's written; one written already opens its block again, which starts it.
     */
    private suspend fun unwritten(
        session: AuthenticatedSession,
        opening: StudyBlockOpeningUnwrittenLesson,
    ): AppRoute? {
        val blockId = opening.blockId
        val waiting = AppRoute.Session(blockId = blockId.toString(), sessionId = opening.sessionId.toString())
        val generation =
            try {
                writeLesson(session, opening.lessonId.toString())
            } catch (e: ApiException) {
                refusals[blockId] = e.toNotWritten()?.takeUnless { it == LessonWriting.Refused(LessonRefusal.NotFound) } ?: throw e
                return waiting
            }

        refusals -= blockId
        return if (generation.status ==
            LessonGeneration.Status.READY
        ) {
            openBlock(session, blockTarget(blockId)).route()
        } else {
            waiting
        }
    }

    private companion object {
        /** Opening saves the day's plan and session and starting marks a block begun; progress changes only as work finishes. */
        val OPENING = setOf(DataDomain.Goals, DataDomain.UserSession)

        /** As a finished block's, since stopping ends the session where it is. */
        val STOPPING = setOf(DataDomain.Goals, DataDomain.LearnerModel, DataDomain.UserProgress, DataDomain.UserSession)
    }
}

private fun lessonRoute(
    lessonId: UUID,
    sessionId: UUID?,
    blockId: UUID?,
    localDate: LocalDate,
    opening: LibraryLessonStartInputOpening,
) = AppRoute.Lesson(
    lessonId.toString(),
    sessionId?.toString(),
    opening = ApiRequestJson.encodeToString(LibraryLessonStartInputOpening.serializer(), opening),
    blockId = blockId?.toString(),
    shownDate = localDate.toString(),
)

/** The contract asks for a request that lost a race with a plan change to be sent once more, on its own. */
private suspend fun <T> retryingOnce(request: suspend () -> T): T =
    try {
        request()
    } catch (e: ApiException) {
        if (e.code == "STUDY_DAY_RETRYABLE") request() else throw e
    }

private fun nextTarget(
    sessionId: UUID,
    shown: UUID,
) = StudyBlockOpeningTarget.NextWrapper(StudyBlockOpeningNext(StudyBlockOpeningNext.Kind.NEXT, sessionId, expectedBlockId = shown))

private fun blockTarget(blockId: UUID) =
    StudyBlockOpeningTarget.BlockWrapper(StudyBlockOpeningBlock(blockId, StudyBlockOpeningBlock.Kind.BLOCK))

fun StudyBlockOpening.route(): AppRoute? =
    when (this) {
        is StudyBlockOpening.StudyBlockOpeningUnknownValue -> {
            null
        }

        is StudyBlockOpening.StudyBlockOpeningLessonValue -> {
            AppRoute.Lesson(value.lessonId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningUnwrittenLessonValue -> {
            AppRoute.Session(blockId = value.blockId.toString(), sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningPreparingLessonValue -> {
            AppRoute.Today
        }

        is StudyBlockOpening.StudyBlockOpeningEssayValue -> {
            AppRoute.Essay(value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningCheckpointValue -> {
            AppRoute.Checkpoint(value.blockId.toString(), value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningMockValue -> {
            AppRoute.Mock(value.blockId.toString(), value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningChallengeValue -> {
            AppRoute.Challenge(value.planItemId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningSessionValue -> {
            value.blockId?.let { AppRoute.QuestionBlock(value.sessionId.toString(), it.toString()) }
                ?: AppRoute.Session(sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningMistakesPracticeValue -> {
            AppRoute.MistakePractice(blockId = value.blockId.toString(), sessionId = value.sessionId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningPatternValue -> {
            AppRoute.Pattern(value.patternId.toString(), value.sessionId.toString(), blockId = value.blockId.toString())
        }

        is StudyBlockOpening.StudyBlockOpeningTodayValue -> {
            AppRoute.Today
        }

        is StudyBlockOpening.StudyBlockOpeningChangedValue -> {
            null
        }
    }

/** A lesson step whose lesson is picked but not written, which a tap asks [StudyOpener] to write. */
fun DayStep.isUnwrittenLesson(): Boolean = kind == StudyBlock.Kind.LEARN && screen == StudyBlock.Screen.SESSION && lessonId != null

/**
 * Where a tap on Today leads instead of opening [step], when the session screen plays it and it
 * hasn't started: its intro, which waits for the learner's Start, so they read what it is first. A
 * lesson opens on its own screen, a step already under way goes on, and a day not opened yet shows
 * only its next step there.
 */
fun DayView.introTo(
    step: DayStep,
    goalId: UUID,
): AppRoute.Session? {
    if (step.maps != null || step.screen != StudyBlock.Screen.SESSION ||
        step.kind == StudyBlock.Kind.LEARN || step.status != StudyBlock.Status.PENDING
    ) {
        return null
    }
    return when {
        sessionId != null && step.id != null -> AppRoute.Session(blockId = step.id.toString(), sessionId = sessionId.toString())
        step.position == nextPosition -> AppRoute.Session(goalId = (this.goalId ?: goalId).toString())
        else -> null
    }
}

/** Names the shown step by its work, never by position alone, so a changed day never opens other work. */
internal fun openDayBody(
    shownDate: LocalDate,
    step: DayStep?,
    next: Boolean,
    timeZone: String,
) = OpenStudyDayRequest(
    shownDate = shownDate,
    keepEmpty = true.takeIf { step == null },
    target =
        step?.shown()?.let { shown ->
            if (next) {
                OpenStudyDayTarget.OpenStudyDayTargetNextValue(
                    OpenStudyDayTargetNext(OpenStudyDayTargetNext.Kind.NEXT, shown),
                )
            } else {
                OpenStudyDayTarget.OpenStudyDayTargetRefValue(
                    OpenStudyDayTargetRef(OpenStudyDayTargetRef.Kind.REF, shown.recode()),
                )
            }
        },
    timeZone = timeZone,
)

internal fun DayStep.shown() =
    OpenStudyDayTargetNextShown(
        areaId = areaId,
        chapterId = chapterId,
        checkpoint = checkpoint?.recode<StudyCheckpoint, StudyCheckpointRef>(),
        flags =
            StudyBlockSkipTargetRefRefFlags(
                extra,
                fullReview,
                mistakesOnly,
                refresh,
                reinforcement,
                weakest,
                mistakesPractice = screen == StudyBlock.Screen.MISTAKES_PRACTICE,
                mapReview = true.takeIf { maps != null },
                mockPreparationReview = true.takeIf { mockPreparationReview },
                returning = StudyBlockSkipTargetRefRefFlags.Returning.entries.firstOrNull { it.value == returning?.value },
            ),
        kind = OpenStudyDayTargetNextShown.Kind.valueOf(kind.name),
        lessonId = lessonId,
        planItemKey = planItemKey,
        position = position,
        patternId = patternId,
    )
