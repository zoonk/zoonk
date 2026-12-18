package com.zoonk.android.feature.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.value
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.missions.OnboardingMissionStore
import com.zoonk.android.feature.plan.PlanOp
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.plan.ResumeFailure
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.feature.session.keepGoing
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.route
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MemoryInsight
import com.zoonk.api.models.PathChangeResult
import com.zoonk.api.models.Today
import com.zoonk.api.models.TodayFocusTest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import java.util.UUID

/** What a tap on Today is waiting for, so only that control shows it. */
sealed interface TodayTap {
    /** Start or Continue, and Enter. */
    data object Next : TodayTap

    data object PracticeInstead : TodayTap

    data class Stop(
        val key: String,
    ) : TodayTap

    /** A mission's row starts the same stop as its row in the list, but shows its wait and failure on itself. */
    data class Mission(
        val key: String,
    ) : TodayTap

    /** "Get lessons" when nobody is writing the next ones. */
    data object Prepare : TodayTap

    data object KeepGoing : TodayTap
}

/** Every write starts from a tap; reading Today never writes. */
class TodayViewModel(
    private val stops: GoalStopStore,
    private val store: TodayStore,
    private val plans: PlanStore,
    private val focusTests: FocusTestStore,
    private val missions: OnboardingMissionStore? = null,
) : ViewModel() {
    private val visits = Visit()

    /** Where a tap leads, for the screen's navigator, with the day it was made on, while the visit that made it lasts. */
    val route = visits.outcome<TodayRoute>()

    var pending by mutableStateOf<TodayTap?>(null)
        private set

    private val tapFailure = visits.outcome<TodayTap>()

    /** The control whose tap failed on this visit. */
    val failed get() = tapFailure.value

    /** A stop that can't start yet (a lesson past the cap, one still being written) opens on Up next, which says so. */
    internal fun start(
        model: TodayModel,
        stop: PathStop,
        tap: TodayTap,
    ) {
        if (pending != null) return
        if (tap == TodayTap.PracticeInstead) {
            return open(model.read, tap, StopRef(model.goalId, stop.practiceKey ?: return))
        }
        val lesson = model.writtenLesson(stop)
        val destination =
            when {
                model.isLocked(stop) || stop.writing || stop.needsIntro -> {
                    AppRoute.Session(goalId = model.goalId.toString(), stopKey = stop.key)
                }

                lesson != null -> {
                    AppRoute.Lesson(
                        lesson,
                        stop = AppRoute.Lesson.Stop(model.goalId.toString(), stop.key),
                    )
                }

                else -> {
                    return open(model.read, tap, stop.ref(model.goalId))
                }
            }
        tapFailure.clear()
        route.send(visit, TodayRoute(destination, model.goalId, model.read.week.today))
    }

    internal fun openMission(
        model: TodayModel,
        stop: StopRef,
    ) {
        val shown =
            model.read.next.rows
                .firstOrNull { it.ref(model.goalId) == stop }
        val tap = TodayTap.Mission(stop.key)
        if (shown != null) start(model, shown, tap) else open(model.read, tap, stop)
    }

    /** A stop that's gone by now opens nothing: Today already draws what came back. */
    private fun open(
        read: TodayRead.Day,
        tap: TodayTap,
        stop: StopRef,
    ) = run(tap) { started ->
        val result = stops.start(stop)
        ((result as? MutationResult.Done)?.value as? StopStart.Open)?.let {
            route.send(started, TodayRoute(it.route, read.today.goal.id, read.week.today))
        }
        result !is MutationResult.Failed
    }

    fun prepare(read: TodayRead.Day) = run(TodayTap.Prepare) { stops.prepare(read.today.goal.id) !is MutationResult.Failed }

    /** Busy until Today shows the goal it went on with. */
    fun keepGoing(
        read: TodayRead.Day,
        offer: NextLevel,
    ) = run(TodayTap.KeepGoing) {
        plans.keepGoing(offer).also { saved ->
            if (saved) store.today.freshState.first { it is LoadState.Loaded || it is LoadState.Failed }
        }
    }

    private var resumeGoalId: UUID? = null
    private val resumeVisit = visits.opening { resumeGoalId = null }
    private val resumeFailed = resumeVisit.outcome<ResumeFailure>()

    fun resumeFailure(goalId: UUID?): ResumeFailure? = resumeFailed.value?.takeIf { resumeGoalId == goalId }

    /** The goal being resumed; it stays busy once saved, until Today's next read shows its day. */
    var resuming by mutableStateOf<UUID?>(null)
        private set

    fun resume(goalId: UUID) {
        if (resuming != null) return
        resuming = goalId
        resumeGoalId = goalId
        resumeFailed.clear()
        val started = resumeVisit.number

        viewModelScope.launch {
            when (val result = store.resume(goalId)) {
                is MutationResult.Done -> {
                    if (result.value) todayReadAgain() else resumeFailed.send(started, ResumeFailure.GoalLimit)
                    resuming = null
                }

                is MutationResult.Failed -> {
                    resumeFailed.send(started, ResumeFailure.Failed)
                    resuming = null
                }

                MutationResult.Obsolete -> {
                    resuming = null
                }
            }
        }
    }

    fun keepResumeFor(pausedGoalId: UUID?) {
        if (resumeGoalId != null && resumeGoalId != pausedGoalId) resumeVisit.end()
    }

    /**
     * Returns once a read of Today has succeeded since the write, which dropped any read already on its way, so a saved
     * answer stays busy until its result shows. A failed read shows the old notice still, so it keeps waiting.
     */
    private suspend fun todayReadAgain() = store.today.freshState.first { it is LoadState.Loaded }

    var noticeHold by mutableStateOf<NoticeHold?>(null)
        private set

    val isAnsweringNotice get() = isAnsweringInsight || isSavingExamChoice

    fun holdNotice(
        read: TodayRead.Day,
        picked: Today.Notice?,
        opens: Boolean,
    ) {
        noticeHold = noticeHold.next(read.today.goal.id, read.week.today, picked, read.today.insight, opens)
    }

    /**
     * Today left the screen (a task over it, another tab) or moved to another goal or day, so the next
     * notice can show on return and a row's failure stays with the day it was tapped on.
     */
    fun endVisit() {
        visits.end()
        noticeHold = null
        examChoiceMade = null
        examChoiceFailedOn = null
        insightAnswers = emptyMap()
    }

    /** An answer or a failed tap that comes back after the learner left Today belongs to no card or row and opens nothing. */
    val visit: Int get() = visits.number

    private val rebuildRetry = visits.outcome<RebuildRetry>()

    internal fun rebuildRetry(read: TodayRead.Day): RebuildRetryPhase? = rebuildRetry.value?.takeIf { it.on == read.noticeVisit() }?.phase

    /** Writes the new lessons again after that stopped: only from the learner's tap, since it runs models. */
    fun retryRebuild(read: TodayRead.Day) {
        if (rebuildRetry(read) == RebuildRetryPhase.Pending) return
        val started = visit
        val pending = RebuildRetry(read.noticeVisit(), RebuildRetryPhase.Pending)
        rebuildRetry.send(started, pending)

        viewModelScope.launch {
            when (plans.retryCountryRebuild(pending.on.goalId)) {
                is MutationResult.Done -> {
                    store.today.refresh()
                    rebuildRetry.acted(pending)
                }

                is MutationResult.Failed -> {
                    rebuildRetry.send(started, pending.copy(phase = RebuildRetryPhase.Failed))
                }

                MutationResult.Obsolete -> {
                    rebuildRetry.acted(pending)
                }
            }
        }
    }

    /** The exam choice just made, so its card says what it did after Today stops asking. */
    var examChoiceMade by mutableStateOf<ExamChoiceMade?>(null)
        private set

    var isDismissingFocusTest by mutableStateOf(false)
        private set

    private val focusTestFailure = visits.outcome<NoticeVisit>()

    /** The goal and day whose "Not now" didn't save on this visit, so the error shows on that notice only. */
    val focusTestFailedOn get() = focusTestFailure.value

    private val focusTestAnswer = visits.outcome<FocusTestDismissed>()

    /** The suggestion just dismissed on this visit, so its card says what "Not now" did after Today stops carrying it. */
    val focusTestDismissed get() = focusTestAnswer.value

    /** "Not now" on the Focus test's suggestion: Today stops suggesting it for this goal. */
    fun dismissFocusTest(
        read: TodayRead.Day,
        test: TodayFocusTest,
    ) {
        if (isDismissingFocusTest) return
        isDismissingFocusTest = true
        val on = read.noticeVisit()
        val started = visit
        focusTestFailure.clear()

        viewModelScope.launch {
            when (focusTests.dismissSuggestion(on.goalId)) {
                is MutationResult.Done -> {
                    focusTestAnswer.send(started, FocusTestDismissed(on, test))
                }

                is MutationResult.Failed -> {
                    focusTestFailure.send(started, on)
                }

                MutationResult.Obsolete -> {}
            }
            isDismissingFocusTest = false
        }
    }

    /** The goal and day whose exam choice didn't save, so the error shows on that notice only. */
    var examChoiceFailedOn by mutableStateOf<NoticeVisit?>(null)
        private set

    /** The answer saving after a goal's exam date passed; it stays once saved, until Today's next read shows what it did. */
    var examOverAnswer by mutableStateOf<ExamOverAnswer?>(null)
        private set

    /** An answer after the exam's date that didn't save on this visit, which the screen says in the app's snackbars. */
    val examOverFailure = visits.outcome<ExamOverAnswer>()

    fun keepStudying(goalId: UUID) =
        answerExamOver(ExamOverAnswer(goalId, archive = false)) { plans.change(goalId, listOf(PlanOp.FullCourse(true))) }

    fun archiveGoal(goalId: UUID) =
        answerExamOver(ExamOverAnswer(goalId, archive = true)) { plans.setStatus(goalId, LearnerSummaryGoal.Status.ARCHIVED) }

    private fun answerExamOver(
        answer: ExamOverAnswer,
        write: suspend () -> MutationResult<*>,
    ) {
        if (examOverAnswer?.goalId == answer.goalId) return
        examOverAnswer = answer
        val started = visit

        viewModelScope.launch {
            val result = write()
            if (result is MutationResult.Done) todayReadAgain()
            examOverAnswer = null
            if (result is MutationResult.Failed) examOverFailure.send(started, answer)
        }
    }

    var isSavingExamChoice by mutableStateOf(false)
        private set

    fun chooseExamOption(
        read: TodayRead.Day,
        group: String,
        subjects: List<String>,
    ) {
        if (isSavingExamChoice) return
        isSavingExamChoice = true
        val on = read.noticeVisit()
        val started = visit
        examChoiceFailedOn = null

        viewModelScope.launch {
            val result = plans.chooseExamOption(on.goalId, group, subjects)
            isSavingExamChoice = false
            if (visit != started) return@launch
            when (result) {
                is MutationResult.Done -> {
                    val change = result.value.change?.takeIf { result.value.status == PathChangeResult.Status.APPLIED }
                    if (change == null) {
                        examChoiceFailedOn = on
                    } else {
                        examChoiceMade = ExamChoiceMade(on, subjects, change.id, change.canUndo)
                    }
                }

                is MutationResult.Failed -> {
                    examChoiceFailedOn = on
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    fun undoExamChoice(made: ExamChoiceMade) {
        if (isSavingExamChoice) return
        isSavingExamChoice = true
        val started = visit
        examChoiceFailedOn = null

        viewModelScope.launch {
            val result = plans.undo(made.visit.goalId, made.changeId)
            isSavingExamChoice = false
            if (visit != started) return@launch
            when (result) {
                is MutationResult.Done -> {
                    if (examChoiceMade == made) examChoiceMade = null
                }

                is MutationResult.Failed -> {
                    examChoiceFailedOn = made.visit
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    /** Kept per insight for this visit, so its card shows what the answer did once Today no longer carries it. */
    var insightAnswers by mutableStateOf(mapOf<UUID, InsightAnswer>())
        private set

    var isAnsweringInsight by mutableStateOf(false)
        private set

    fun noteInsight(insight: MemoryInsight) {
        if (isAnsweringInsight) return
        isAnsweringInsight = true
        insightAnswers -= insight.id
        val started = visit

        viewModelScope.launch {
            val result = store.answerInsight(insight)
            isAnsweringInsight = false
            if (visit != started || result == MutationResult.Obsolete) return@launch
            insightAnswers += insight.id to if (result is MutationResult.Done) InsightAnswer.Noted else InsightAnswer.Failed
        }
    }

    /** [write] gets the visit that asked, and says whether it worked. */
    private fun run(
        tap: TodayTap,
        write: suspend (started: Int) -> Boolean,
    ) {
        if (pending != null) return
        pending = tap
        tapFailure.clear()
        val started = visit

        viewModelScope.launch {
            if (!write(started)) tapFailure.send(started, tap)
            pending = null
        }
    }

    /** A skip or a restore of the onboarding missions is saving: the sheet's controls wait for it. */
    var changingMissions by mutableStateOf(false)
        private set

    /** Skips onboarding missions or steps by [keys]; every mission key ends them all. */
    fun skipMissions(keys: List<String>) {
        val store = missions ?: return
        if (changingMissions) return
        changingMissions = true
        viewModelScope.launch {
            store.skip(keys)
            changingMissions = false
        }
    }

    /** Brings back a skipped mission or step. */
    fun restoreMission(key: String) {
        val store = missions ?: return
        if (changingMissions) return
        changingMissions = true
        viewModelScope.launch {
            store.restore(key)
            changingMissions = false
        }
    }
}

/** A tap's destination; one made on a day opens only while Today still shows that goal and day. */
data class TodayRoute(
    val route: AppRoute,
    val goalId: UUID? = null,
    val localDate: kotlinx.datetime.LocalDate? = null,
)

enum class InsightAnswer { Noted, Failed }

/** The goal and day a notice belongs to: an answer shows only on them. */
data class NoticeVisit(
    val goalId: UUID,
    val date: LocalDate,
)

fun TodayRead.Day.noticeVisit(): NoticeVisit = NoticeVisit(today.goal.id, week.today)

internal enum class RebuildRetryPhase { Pending, Failed }

private data class RebuildRetry(
    val on: NoticeVisit,
    val phase: RebuildRetryPhase,
)

data class FocusTestDismissed(
    val visit: NoticeVisit,
    val test: TodayFocusTest,
)

data class ExamChoiceMade(
    val visit: NoticeVisit,
    val subjects: List<String>,
    val changeId: UUID,
    val canUndo: Boolean,
)

data class ExamOverAnswer(
    val goalId: UUID,
    val archive: Boolean,
)
