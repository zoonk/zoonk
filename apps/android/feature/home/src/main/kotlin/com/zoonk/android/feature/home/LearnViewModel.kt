package com.zoonk.android.feature.home

import androidx.compose.runtime.getValue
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
import com.zoonk.android.feature.session.GoalStopStore
import com.zoonk.android.feature.session.NextLevel
import com.zoonk.android.feature.session.PathStop
import com.zoonk.android.feature.session.StopRef
import com.zoonk.android.feature.session.StopStart
import com.zoonk.android.feature.session.keepGoing
import com.zoonk.android.feature.session.ref
import com.zoonk.android.feature.session.route
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.stages.ResumeFailure
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.LearnQuietRow
import com.zoonk.api.models.PathChangeResult
import com.zoonk.api.models.TodayFocusTest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import java.util.UUID

/** What a tap on Learn is waiting for, so only that control shows it. */
sealed interface LearnTap {
    /** Start or Continue, and Enter. */
    data class Next(
        val key: String,
    ) : LearnTap

    data class Quiet(
        val key: String,
    ) : LearnTap

    data class Stop(
        val key: String,
    ) : LearnTap

    /** A mission's row starts the same stop as its row in the list, but shows its wait and failure on itself. */
    data class Mission(
        val key: String,
    ) : LearnTap

    /** "Get lessons" when nobody is writing the next ones. */
    data object Prepare : LearnTap

    data object KeepGoing : LearnTap

    /** "Add back" on a stage that left the plan as known. */
    data object AddBack : LearnTap
}

/** Every write starts from a tap; reading Learn never writes. */
class LearnViewModel(
    private val stops: GoalStopStore,
    private val store: LearnStore,
    private val plans: PlanStore,
    private val focusTests: FocusTestStore,
    private val missions: OnboardingMissionStore? = null,
) : ViewModel() {
    private val visits = Visit()

    /** Where a tap leads, for the screen's navigator, with the day it was made on, while the visit that made it lasts. */
    val route = visits.outcome<LearnRoute>()

    var pending by mutableStateOf<LearnTap?>(null)
        private set

    private val tapFailure = visits.outcome<LearnTap>()

    /** The control whose tap failed on this visit. */
    val failed get() = tapFailure.value

    /** A stop that can't start yet (a lesson past the cap, one still being written) opens on Up next, which says so. */
    internal fun start(
        model: LearnModel,
        stop: PathStop,
        tap: LearnTap,
    ) {
        if (pending != null) return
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
        route.send(visit, LearnRoute(destination, model.goalId, model.read.week.today))
    }

    internal fun openMission(
        model: LearnModel,
        stop: StopRef,
    ) {
        val shown =
            model.read.next.rows
                .firstOrNull { it.ref(model.goalId) == stop }
        val tap = LearnTap.Mission(stop.key)
        if (shown != null) start(model, shown, tap) else open(model.read, tap, stop)
    }

    /** A stop that's gone by now opens nothing: Learn already draws what came back. */
    private fun open(
        read: LearnRead.Day,
        tap: LearnTap,
        stop: StopRef,
    ) = run(tap) { started ->
        val result = stops.start(stop)
        ((result as? MutationResult.Done)?.value as? StopStart.Open)?.let {
            route.send(started, LearnRoute(it.route, read.learn.goal.id, read.week.today))
        }
        result !is MutationResult.Failed
    }

    fun prepare(read: LearnRead.Day) = run(LearnTap.Prepare) { stops.prepare(read.learn.goal.id) !is MutationResult.Failed }

    /** Busy until Learn shows the goal it went on with. */
    fun keepGoing(
        read: LearnRead.Day,
        offer: NextLevel,
    ) = run(LearnTap.KeepGoing) {
        plans.keepGoing(offer).also { saved ->
            if (saved) store.learn.freshState.first { it is LoadState.Loaded || it is LoadState.Failed }
        }
    }

    /** Its lessons are the next ones again, so Learn opens on it as the learner's own stage. */
    fun addBack(
        read: LearnRead.Day,
        stopKey: String,
    ) = run(LearnTap.AddBack) { started ->
        val goalId = read.learn.goal.id
        val saved = plans.addBack(goalId, stopKey, topic = true) is MutationResult.Done
        if (saved) {
            store.learn.freshState.first { it is LoadState.Loaded || it is LoadState.Failed }
            route.send(started, LearnRoute(AppRoute.Learn, goalId, read.week.today))
        }
        saved
    }

    private var resumeGoalId: UUID? = null
    private val resumeVisit = visits.opening { resumeGoalId = null }
    private val resumeFailed = resumeVisit.outcome<ResumeFailure>()

    fun resumeFailure(goalId: UUID?): ResumeFailure? = resumeFailed.value?.takeIf { resumeGoalId == goalId }

    /** The goal being resumed; it stays busy once saved, until Learn's next read shows its day. */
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
                    if (result.value) learnReadAgain() else resumeFailed.send(started, ResumeFailure.GoalLimit)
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
     * Returns once a read of Learn has succeeded since the write, which dropped any read already on its way, so a saved
     * answer stays busy until its result shows. A failed read shows the old notice still, so it keeps waiting.
     */
    private suspend fun learnReadAgain() = store.learn.freshState.first { it is LoadState.Loaded }

    var noticeHold by mutableStateOf<NoticeHold?>(null)
        private set

    fun holdNotice(
        read: LearnRead.Day,
        picked: LearnQuietRow.Kind?,
        opens: Boolean,
    ) {
        noticeHold = noticeHold.next(read.learn.goal.id, read.week.today, picked, opens)
    }

    /**
     * Learn left the screen (a task over it, another tab) or moved to another goal or day, so the next
     * notice can show on return and a row's failure stays with the day it was tapped on.
     */
    fun endVisit() {
        visits.end()
        noticeHold = null
    }

    /** An answer or a failed tap that comes back after the learner left Learn belongs to no card or row and opens nothing. */
    val visit: Int get() = visits.number

    private val rebuildRetry = visits.outcome<RebuildRetry>()

    internal fun rebuildRetry(read: LearnRead.Day): RebuildRetryPhase? = rebuildRetry.value?.takeIf { it.on == read.noticeVisit() }?.phase

    /** Writes the new lessons again after that stopped: only from the learner's tap, since it runs models. */
    fun retryRebuild(read: LearnRead.Day) {
        if (rebuildRetry(read) == RebuildRetryPhase.Pending) return
        val started = visit
        val pending = RebuildRetry(read.noticeVisit(), RebuildRetryPhase.Pending)
        rebuildRetry.send(started, pending)

        viewModelScope.launch {
            when (plans.retryGoalRebuild(pending.on.goalId)) {
                is MutationResult.Done -> {
                    store.learn.refresh()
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

    private val examChoiceAnswer = visits.outcome<ExamChoiceMade>()

    /** The exam choice just made on this visit, so its card says what it did after Learn stops asking. */
    val examChoiceMade get() = examChoiceAnswer.value

    var isDismissingFocusTest by mutableStateOf(false)
        private set

    private val focusTestFailure = visits.outcome<NoticeVisit>()

    /** The goal and day whose "Not now" didn't save on this visit, so the error shows on that notice only. */
    val focusTestFailedOn get() = focusTestFailure.value

    private val focusTestAnswer = visits.outcome<FocusTestDismissed>()

    /** The suggestion just dismissed on this visit, so its card says what "Not now" did after Learn stops carrying it. */
    val focusTestDismissed get() = focusTestAnswer.value

    /** "Not now" on the Focus test's suggestion: Learn stops suggesting it for this goal. */
    fun dismissFocusTest(
        read: LearnRead.Day,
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

    private val examChoiceFailure = visits.outcome<NoticeVisit>()

    /** The goal and day whose exam choice didn't save on this visit, so the error shows on that notice only. */
    val examChoiceFailedOn get() = examChoiceFailure.value

    /** The answer saving after a goal's exam date passed; it stays once saved, until Learn's next read shows what it did. */
    var examOverAnswer by mutableStateOf<UUID?>(null)
        private set

    /** An answer after the exam's date that didn't save on this visit, which the screen says in the app's snackbars. */
    val examOverFailure = visits.outcome<UUID>()

    fun keepStudying(goalId: UUID) {
        if (examOverAnswer != null) return
        examOverAnswer = goalId
        val started = visit

        viewModelScope.launch {
            val result = plans.change(goalId, listOf(PlanOp.FullCourse(true)))
            if (result is MutationResult.Done) learnReadAgain()
            examOverAnswer = null
            if (result is MutationResult.Failed) examOverFailure.send(started, goalId)
        }
    }

    var isSavingExamChoice by mutableStateOf(false)
        private set

    fun chooseExamOption(
        read: LearnRead.Day,
        group: String,
        subjects: List<String>,
    ) {
        if (isSavingExamChoice) return
        isSavingExamChoice = true
        val on = read.noticeVisit()
        val started = visit
        examChoiceFailure.clear()

        viewModelScope.launch {
            val result = plans.chooseExamOption(on.goalId, group, subjects)
            isSavingExamChoice = false
            when (result) {
                is MutationResult.Done -> {
                    val change = result.value.change?.takeIf { result.value.status == PathChangeResult.Status.APPLIED }
                    if (change == null) {
                        examChoiceFailure.send(started, on)
                    } else {
                        examChoiceAnswer.send(started, ExamChoiceMade(on, subjects, change.id, change.canUndo))
                    }
                }

                is MutationResult.Failed -> {
                    examChoiceFailure.send(started, on)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    fun undoExamChoice(made: ExamChoiceMade) {
        if (isSavingExamChoice) return
        isSavingExamChoice = true
        val started = visit
        examChoiceFailure.clear()

        viewModelScope.launch {
            val result = plans.undo(made.visit.goalId, made.changeId)
            isSavingExamChoice = false
            when (result) {
                is MutationResult.Done -> {
                    examChoiceAnswer.acted(made)
                }

                is MutationResult.Failed -> {
                    examChoiceFailure.send(started, made.visit)
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    /** [write] gets the visit that asked, and says whether it worked. */
    private fun run(
        tap: LearnTap,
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

    /** The missions sheet while it's open: a change that didn't save says so only on it. */
    val missionsVisit = visits.opening()

    private val missionsFailure = missionsVisit.outcome<Unit>()

    val missionsFailed: Boolean get() = missionsFailure.value != null

    /** Skips onboarding missions or steps by [keys]; every mission key ends them all. */
    fun skipMissions(keys: List<String>) = changeMissions { it.skip(keys) }

    /** Brings back a skipped mission or step. */
    fun restoreMission(key: String) = changeMissions { it.restore(key) }

    private fun changeMissions(change: suspend (OnboardingMissionStore) -> MutationResult<*>) {
        val store = missions ?: return
        if (changingMissions) return
        changingMissions = true
        missionsFailure.clear()
        val started = missionsVisit.number

        viewModelScope.launch {
            if (change(store) is MutationResult.Failed) missionsFailure.send(started, Unit)
            changingMissions = false
        }
    }
}

/** A tap's destination; one made on a day opens only while Learn still shows that goal and day. */
data class LearnRoute(
    val route: AppRoute,
    val goalId: UUID? = null,
    val localDate: kotlinx.datetime.LocalDate? = null,
)

/** The goal and day a notice belongs to: an answer shows only on them. */
data class NoticeVisit(
    val goalId: UUID,
    val date: LocalDate,
)

fun LearnRead.Day.noticeVisit(): NoticeVisit = NoticeVisit(learn.goal.id, week.today)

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
