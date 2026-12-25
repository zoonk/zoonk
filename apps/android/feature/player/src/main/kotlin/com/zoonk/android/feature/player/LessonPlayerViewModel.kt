package com.zoonk.android.feature.player

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AppCache
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.DraftStore
import com.zoonk.android.data.EventTracker
import com.zoonk.android.data.LearningProfileStore
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.SessionSource
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SpokenTakes
import com.zoonk.android.feature.audio.VoiceRecording
import com.zoonk.android.feature.goalcontent.ChapterKey
import com.zoonk.android.feature.goalcontent.GoalContentStore
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.feature.onboarding.PickedFile
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.LessonRun
import com.zoonk.android.feature.player.model.LessonLoad
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.rating.RatingRequests
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.LessonClockInput
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LessonStepCheckInput
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.LibraryLessonRun
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.SketchUpload
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.UUID

/** [fit] is where a guest's lesson sits in its course; null outside a public chapter. */
@Immutable
data class LessonEnding(
    val nextLessonId: String? = null,
    val guest: Boolean = false,
    val fit: LessonFit? = null,
    val inSession: Boolean = false,
    /** A lesson to try: its end offers something else to learn, never an account. */
    val tried: Boolean = false,
)

/** A lesson of a learner's own: the stop, goal or chapter it was opened from, and where its end leads. */
class LessonPlayerViewModel(
    lessonId: String,
    private var studySessionId: String?,
    firstAnswer: String?,
    private val store: LessonPlayerStore,
    cache: AppCache,
    sessions: SessionSource,
    choices: TodayChoices,
    drafts: DraftStore,
    private val endsAsGuest: () -> Boolean = { false },
    private val activeGoalId: () -> String? = { null },
    private val lessonStarted: Resource<Boolean>? = null,
    private val chapters: GoalContentStore? = null,
    analytics: EventTracker = EventTracker {},
    saved: SavedStateHandle,
    now: () -> Long = System::currentTimeMillis,
    tapped: Boolean = false,
    private val openStop: (suspend () -> MutationResult<StopStart>)? = null,
    hosted: Boolean = false,
    /** Called as the run's start is sent: what the run says of its save, or one the server took since. */
    private val runStarting: (lessonId: String) -> (saved: Boolean) -> Boolean = { { it } },
    /** Where the lesson's "…" menu turns sounds on and off; none in a host that keeps the menu without it. */
    private val profile: LearningProfileStore? = null,
    /** Where the lesson's "…" menu switches the script a language is read in; none in a host without it. */
    private val readingScripts: ReadingScriptStore? = null,
    takes: SpokenTakes? = null,
    /** The goal whose place opened this lesson (its lesson 1, or one tried in its wait): the lesson counts for it. */
    private val startsForGoalId: String? = null,
    /** A lesson to try, from a goal box or a goal's wait. */
    private val tried: Boolean = false,
    /** Counts "See your plan" on lesson 1's "See plan", answering with the missions it finished. */
    private val markPlanRevealed: (suspend (goalId: String) -> WriteOutcome<OnboardingMissions?>)? = null,
    /** Hears each lesson finished, to ask for a store rating once it closes; none in a test. */
    private val ratings: RatingRequests? = null,
) : LessonRunViewModel(
        lessonId = lessonId,
        firstAnswer = firstAnswer,
        cache = cache,
        sessions = sessions,
        choices = choices,
        drafts = drafts,
        analytics = analytics,
        saved = saved,
        now = now,
        tapped = tapped,
        hosted = hosted,
        takes = takes,
    ) {
    val blockSessionId: String? get() = studySessionId

    private val mutableEnding = MutableStateFlow(LessonEnding(inSession = studySessionId != null))

    /** Where the lesson's end leads, read once it's saved. */
    val ending: StateFlow<LessonEnding> = mutableEnding.asStateFlow()

    val openElsewhere = visit.outcome<AppRoute>()

    private var replay = false
    private var sceneRecorded = false

    /** The visit whose start is on its way. */
    private var startVisit = visit.number
    private var shownSaved: (Boolean) -> Boolean = { it }
    private var runSaved by mutableStateOf<(() -> Boolean)?>(null)

    /**
     * Whether the lesson is saved, as its run said or as the server took a save since, which outlasts the save visit
     * a covering screen ends; null until a lesson of the library starts.
     */
    val lessonSaved: Boolean? get() = runSaved?.invoke()

    override suspend fun readLesson(again: Boolean): PlayableLesson? {
        val read = store.lesson(lessonId)
        if (again) read.refresh() else read.load()
        return (read.state.value.value as? LessonLoad.Ready)?.lesson
    }

    override fun lessonChanged() = store.lesson(lessonId).invalidate()

    override val places get() = store.places

    override suspend fun sendStart(
        session: AuthenticatedSession,
        runId: String?,
    ): LibraryLessonRun? =
        try {
            when (val started = store.api.start(session, lessonId, studySessionId, runId, startsForGoalId)) {
                is LessonStart.Started -> started.run
            }
        } catch (e: ApiException) {
            if (e.status != 409 || e.code != "SETUP_REQUIRED") throw e
            if (runId == null) {
                val goalId = startsForGoalId ?: activeGoalId()
                openElsewhere.send(startVisit, goalId?.let { AppRoute.GoalSetup(it) } ?: AppRoute.Today)
            }
            null
        }

    override suspend fun sendCheck(
        session: AuthenticatedSession,
        stepId: String,
        input: LessonStepCheckInput,
    ) = store.api.check(session, stepId, input)

    override suspend fun sendClock(
        session: AuthenticatedSession,
        input: LessonClockInput,
    ) = store.api.clock(session, lessonId, input)

    override suspend fun sendCompletion(
        session: AuthenticatedSession,
        runId: String,
        skippedWriting: List<String>,
        unplayable: List<String>,
    ): LibraryLessonCompletion? =
        try {
            store.api.complete(session, lessonId, runId, skippedWriting, unplayable)
        } catch (e: ApiException) {
            if (e.status == UNPROCESSABLE) null else throw e
        }

    override suspend fun sendTake(
        session: AuthenticatedSession,
        stepId: String,
        recording: VoiceRecording,
    ) = store.api.speak(session, stepId, recording, studySessionId)

    override suspend fun sendSketch(
        session: AuthenticatedSession,
        file: PickedFile,
        sketch: SketchUpload,
    ) = store.api.uploadSketch(session, file, sketch)

    override suspend fun sendWhy(
        session: AuthenticatedSession,
        stepId: String,
        answer: String,
    ) = store.api.explainAnswer(session, stepId, answer)

    override fun exampleLine(stepId: String): Resource<String> = store.exampleLine(stepId)

    override suspend fun writeExampleLines(
        session: AuthenticatedSession,
        stepId: String,
    ) = store.api.writeExampleLines(session, stepId)

    override fun onOpened() {
        mutableEnding.value = LessonEnding(inSession = studySessionId != null)
    }

    override fun onStarting() {
        shownSaved = runStarting(lessonId)
    }

    override fun onStarted(run: LibraryLessonRun) {
        studySessionId = run.sessionId?.toString()
        mutableEnding.value = LessonEnding(inSession = studySessionId != null)
        replay = run.replay
        val shown = shownSaved
        if (!hosted) runSaved = { shown(run.saved) }
    }

    override fun firstSceneVisible() {
        if (sceneRecorded) return
        sceneRecorded = true
        analytics.track(
            AnalyticsEvent.OnboardingProgressed("first_scene_visible", goalId = activeGoalId(), lessonId = lessonId, at = now()),
        )
    }

    override fun onFirstAnswer() {
        analytics.track(AnalyticsEvent.OnboardingProgressed("first_answer", goalId = activeGoalId(), lessonId = lessonId, at = now()))
    }

    override fun onAnswerRecorded() = listOfNotNull(lessonStarted?.replacing(true))

    override suspend fun onFinished(completion: LibraryLessonCompletion) {
        readEnding()
        ratings?.lessonFinished()
    }

    override suspend fun admit(): Boolean {
        startVisit = visit.number
        if (openStop == null || studySessionId != null) return true
        if (sessions.current != owner) return false
        val started = startVisit
        val result = openStop()
        if (sessions.current != owner || visit.number != started) return false
        when (result) {
            is MutationResult.Done -> {
                val route = (result.value as? StopStart.Open)?.route ?: AppRoute.Today
                if (route is AppRoute.Lesson && route.lessonId == lessonId && route.sessionId != null) {
                    studySessionId = route.sessionId
                    return true
                }
                openElsewhere.send(started, route)
            }

            is MutationResult.Failed -> {
                dispatch(LessonAction.RunRefused(LessonRefusal.Failed))
            }

            MutationResult.Obsolete -> {
                return false
            }
        }
        return false
    }

    val soundSaveFailed = visit.outcome<Unit>()

    var savingSounds by mutableStateOf(false)
        private set

    fun setSoundsEnabled(enabled: Boolean) {
        if (savingSounds) return
        val store = profile ?: return
        val session = owner ?: return
        val asked = visit.number
        savingSounds = true
        viewModelScope.launch {
            try {
                if (!store.setSoundsEnabled(enabled) && sessions.current == session) soundSaveFailed.send(asked, Unit)
            } finally {
                savingSounds = false
            }
        }
    }

    override val switchesScript get() = readingScripts != null

    override suspend fun setScript(
        language: String,
        script: ReadingScript,
    ) = readingScripts?.set(language, script) is MutationResult.Done

    private val offerFailure = visit.outcome<Unit>()

    /** "Not now" on the lesson end's offer to check the learner's level didn't save on this visit. */
    val offerFailed get() = offerFailure.value != null

    /** The learner said "Not now" to the lesson end's offer, which waits until something new happens. */
    var offerDismissed by mutableStateOf(false)
        private set

    var dismissingOffer by mutableStateOf(false)
        private set

    fun dismissOffer() {
        val runId = (state.value?.run as? LessonRun.Started)?.runId ?: return
        if (dismissingOffer) return
        dismissingOffer = true
        offerFailure.clear()
        val asked = visit.number
        viewModelScope.launch {
            when (cache.mutate { session -> store.api.dismissPlacementOffer(session, lessonId, runId) }) {
                is MutationResult.Done -> {
                    offerDismissed = true
                }

                is MutationResult.Failed -> {
                    offerFailure.send(asked, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            dismissingOffer = false
        }
    }

    /** Lesson 1's "See plan" is counting the plan seen. */
    var seeingPlan by mutableStateOf(false)
        private set

    /** Where "See plan" leads once counted: the plan's reveal, with a mission it finished over it. */
    val planSeen = visit.outcome<PlanSeen>()

    private val planSeenFailure = visit.outcome<Unit>()

    val seePlanFailed get() = planSeenFailure.value != null

    /**
     * Lesson 1's "See plan": with the plan ready it counts the first mission's last step, so a mission it finishes plays
     * before the plan; while the plan is built it leads to its wait, whose own "See plan" counts it.
     */
    fun seePlan(
        goalId: String,
        planReady: Boolean,
    ) {
        if (seeingPlan) return
        val asked = visit.number
        val mark = markPlanRevealed
        if (!planReady || mark == null) {
            planSeen.send(asked, PlanSeen(AppRoute.GoalSetup(goalId)))
            return
        }
        seeingPlan = true
        planSeenFailure.clear()
        viewModelScope.launch {
            when (val marked = mark(goalId)) {
                is WriteOutcome.Done -> planSeen.send(asked, PlanSeen(AppRoute.GoalSetup(goalId, reveal = true), marked.value))
                WriteOutcome.Obsolete -> Unit
                else -> planSeenFailure.send(asked, Unit)
            }
            seeingPlan = false
        }
    }

    /**
     * A guest's lesson from the catalog ([endsAsGuest]) ends with where it fits and "Build my plan"; a chapter's
     * lesson with its next one, unless the learner had already finished it and came back to review.
     */
    private suspend fun readEnding() {
        val session = owner ?: return

        if (studySessionId != null) return

        val ending =
            try {
                if (endsAsGuest()) {
                    LessonEnding(guest = true, fit = store.api.fit(session, lessonId), tried = tried)
                } else {
                    LessonEnding(nextLessonId = lesson?.chapterId?.takeUnless { replay }?.let { nextLessonIn(it) })
                }
            } catch (e: ApiException) {
                LessonEnding(guest = endsAsGuest(), tried = tried)
            }

        if (sessions.current == session) mutableEnding.value = ending
    }

    private suspend fun nextLessonIn(chapterId: String): String? {
        val goalId = activeGoalId() ?: return null
        val lessons = chapters?.lessons(ChapterKey(UUID.fromString(goalId), UUID.fromString(chapterId))) ?: return null
        return nextPlannedLesson(lessons, lessonId)?.lessonId?.toString()
    }

    private companion object {
        const val UNPROCESSABLE = 422
    }
}

/** Where lesson 1's "See plan" leads, and the missions counting it finished, played over it. */
class PlanSeen(
    val route: AppRoute,
    val missions: OnboardingMissions? = null,
)
