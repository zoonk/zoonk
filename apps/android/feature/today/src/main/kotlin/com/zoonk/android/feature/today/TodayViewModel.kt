package com.zoonk.android.feature.today

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.feature.focustest.FocusTestStore
import com.zoonk.android.feature.plan.PlanOp
import com.zoonk.android.feature.plan.PlanStore
import com.zoonk.android.feature.plan.ResumeFailure
import com.zoonk.android.feature.session.DayStep
import com.zoonk.android.feature.session.StudyOpener
import com.zoonk.android.feature.session.introTo
import com.zoonk.android.navigation.AppRoute
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.MemoryInsight
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.PlanChangeDecisionInput
import com.zoonk.api.models.PlanChangeResult
import com.zoonk.api.models.SuggestedGoal
import com.zoonk.api.models.Today
import com.zoonk.api.models.TodayFocusTest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.datetime.LocalDate
import java.util.UUID

/** What a tap on Today is waiting for, so only that control shows it. */
sealed interface TodayTap {
    /** Start or Continue, and Enter. */
    data object Continue : TodayTap

    data class Step(
        val position: Long,
    ) : TodayTap

    /** A missions card row: it opens the same block as a queue row, but shows its wait and failure on itself. */
    data class Mission(
        val position: Long,
    ) : TodayTap

    /** "Keep learning" and "Practice for N minutes". */
    data object KeepLearning : TodayTap

    /** The up-next list's first row: Keep learning's request, waited on in the row. */
    data object UpNext : TodayTap

    /** "Get lessons" on a day nobody is writing yet. */
    data object Prepare : TodayTap
}

/** Every write starts from a tap; reading Today never writes. */
class TodayViewModel(
    private val opener: StudyOpener,
    private val store: TodayStore,
    private val plans: PlanStore,
    private val focusTests: FocusTestStore,
) : ViewModel() {
    private val visits = Visit()

    /** Where a tap leads, for the screen's navigator, with the day it was made on, while the visit that made it lasts. */
    val route = visits.outcome<TodayRoute>()

    var pending by mutableStateOf<TodayTap?>(null)
        private set

    private val tapFailure = visits.outcome<TodayTap>()

    /** The row whose tap failed on this visit. */
    val failed get() = tapFailure.value

    fun open(
        read: TodayRead.Day,
        step: DayStep,
        next: Boolean,
    ) {
        run(read, if (next) TodayTap.Continue else TodayTap.Step(step.position)) {
            opener.openRow(read.day, step, read.today.goal.id, next)
        }
    }

    /** A mission card's block; on a day not saved yet it opens as its row does. */
    fun openMission(
        read: TodayRead.Day,
        step: DayStep,
    ) {
        val blockId = step.id
        if (showIntro(read, step)) return
        run(read, TodayTap.Mission(step.position)) {
            if (blockId == null) opener.open(read.day, step, false, read.today.goal.id) else opener.openMission(blockId)
        }
    }

    private fun showIntro(
        read: TodayRead.Day,
        step: DayStep,
    ): Boolean {
        val intro = read.day.introTo(step, read.today.goal.id) ?: return false
        if (pending == null) {
            tapFailure.clear()
            route.send(visit, TodayRoute(intro, read.today.goal.id, read.day.localDate))
        }
        return true
    }

    fun keepLearning(
        read: TodayRead.Day,
        fromUpNext: Boolean = false,
    ) = run(read, if (fromUpNext) TodayTap.UpNext else TodayTap.KeepLearning) {
        opener.addExtraTime(read.day, read.today.goal.id)
    }

    fun prepareLessons(read: TodayRead.Day) =
        run(read, TodayTap.Prepare) {
            when (val result = store.prepareLessons(read.today.goal.id)) {
                is MutationResult.Done -> MutationResult.Done(null)
                is MutationResult.Failed -> result
                MutationResult.Obsolete -> MutationResult.Obsolete
            }
        }

    var isCatchingUp by mutableStateOf(false)
        private set

    private val catchUpFailure = visits.outcome<Unit>()

    /** Catching up didn't save, on this visit. */
    val catchUpFailed get() = catchUpFailure.value != null

    fun catchUp(read: TodayRead.Day) {
        if (isCatchingUp) return
        isCatchingUp = true
        catchUpFailure.clear()
        val started = visit

        viewModelScope.launch {
            if (opener.catchUp(read.day, read.today.goal.id) is MutationResult.Failed) catchUpFailure.send(started, Unit)
            isCatchingUp = false
        }
    }

    private val resumeFailed = visits.outcome<ResumeFailure>()

    /** Why Resume didn't save, on this visit. */
    val resumeFailure: ResumeFailure? get() = resumeFailed.value

    /** The goal being resumed; it stays busy once saved, until Today's next read shows its day. */
    var resuming by mutableStateOf<UUID?>(null)
        private set

    fun resume(goalId: UUID) {
        if (resuming != null) return
        resuming = goalId
        resumeFailed.clear()
        val started = visit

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

    /** Today no longer shows a paused goal, so a resume that failed says nothing about a later pause. */
    fun resumed() = resumeFailed.clear()

    /**
     * Returns once a read of Today has succeeded since the write, which dropped any read already on its way, so a saved
     * answer stays busy until its result shows. A failed read shows the old notice still, so it keeps waiting.
     */
    private suspend fun todayReadAgain() = store.today.freshState.first { it is LoadState.Loaded }

    var isAnswering by mutableStateOf(false)
        private set

    private val answerFailure = visits.outcome<Unit>()

    val answerFailed get() = answerFailure.value != null

    var noticeHold by mutableStateOf<NoticeHold?>(null)
        private set

    val isAnsweringNotice get() = isAnswering || isAnsweringInsight || isSavingPlanChange || isSavingExamChoice

    fun holdNotice(
        read: TodayRead.Day,
        picked: Today.Notice?,
        opens: Boolean,
    ) {
        noticeHold = noticeHold.next(read.today.goal.id, read.day.localDate, picked, read.today.insight, opens)
    }

    /**
     * Today left the screen (a task over it, another tab) or moved to another goal or day, so the next
     * notice can show on return and a row's failure stays with the day it was tapped on.
     */
    fun endVisit() {
        visits.end()
        doneOpen = false
        moreOpen = false
        skipFocus = null
        noticeHold = null
        planChangeAnswer = null
        repricedChange = null
        planChangeFailedOn = null
        examChoiceMade = null
        examChoiceFailedOn = null
        insightAnswers = emptyMap()
        repricedInsights = emptyMap()
    }

    /** An answer or a failed tap that comes back after the learner left Today belongs to no card or row and opens nothing. */
    val visit: Int get() = visits.number

    /** The queue's folds, opened for this visit only: every visit starts with the day folded. */
    var doneOpen by mutableStateOf(false)
    var moreOpen by mutableStateOf(false)

    /** A skip or a put-back waiting for the day to show it, so focus follows the row's "⋯" to where it went. */
    var skipFocus by mutableStateOf<SkipFocus?>(null)

    /** A plan change answered here, so its card says what the answer did after Today moves on. */
    var planChangeAnswer by mutableStateOf<PlanChangeAnswer?>(null)
        private set

    /** An accept whose numbers moved since the card showed them: the card asks again with today's. */
    var repricedChange by mutableStateOf<RepricedChange?>(null)
        private set

    /** The goal and day whose plan change didn't save, so the error shows on that notice only. */
    var planChangeFailedOn by mutableStateOf<NoticeVisit?>(null)
        private set

    var isSavingPlanChange by mutableStateOf(false)
        private set

    /** A change offered again (an undo can do that) isn't an answer: its card follows Today's read again. */
    fun decidePlanChange(
        read: TodayRead.Day,
        change: PlanChange,
        status: PlanChangeDecisionInput.Status,
    ) {
        if (isSavingPlanChange) return
        isSavingPlanChange = true
        val on = read.noticeVisit()
        val started = visit
        planChangeFailedOn = null

        viewModelScope.launch {
            val result = plans.decideChange(on.goalId, change, status)
            isSavingPlanChange = false
            if (visit != started) return@launch
            when (result) {
                is MutationResult.Done -> {
                    val saved = result.value
                    val proposed = saved.status == PlanChange.Status.PROPOSED
                    if (status == PlanChangeDecisionInput.Status.APPLIED && saved.status == PlanChange.Status.APPLIED &&
                        saved.effect?.audience != null
                    ) {
                        rebuildSeen.clear()
                    }
                    planChangeAnswer = PlanChangeAnswer(on, status, saved).takeIf { !proposed }
                    repricedChange = RepricedChange(on, saved).takeIf { proposed && status == PlanChangeDecisionInput.Status.APPLIED }
                }

                is MutationResult.Failed -> {
                    planChangeFailedOn = on
                }

                MutationResult.Obsolete -> {}
            }
        }
    }

    private val rebuildRetry = visits.outcome<RebuildRetry>()
    private val rebuildSeen = visits.outcome<NoticeVisit>()

    internal fun rebuildRetry(read: TodayRead.Day): RebuildRetryPhase? = rebuildRetry.value?.takeIf { it.on == read.noticeVisit() }?.phase

    internal fun hasSeenRebuild(read: TodayRead.Day): Boolean = rebuildSeen.value == read.noticeVisit()

    /** A read that doesn't say the rebuild stopped has seen the new run, so the next stop offers Try again. */
    fun rebuildRead(read: TodayRead.Day) {
        if (read.today.rebuild != null) {
            rebuildSeen.send(visit, read.noticeVisit())
        }
        if (read.today.rebuild != Today.Rebuild.FAILED && rebuildRetry(read) == RebuildRetryPhase.Started) {
            rebuildRetry.clear()
        }
    }

    /** Writes the new lessons again after that stopped: only from the learner's tap, since it runs models. */
    fun retryRebuild(read: TodayRead.Day) {
        if (rebuildRetry(read) == RebuildRetryPhase.Pending) return
        val started = visit
        val pending = RebuildRetry(read.noticeVisit(), RebuildRetryPhase.Pending)
        rebuildRetry.send(started, pending)

        viewModelScope.launch {
            when (plans.retryCountryRebuild(pending.on.goalId)) {
                is MutationResult.Done -> rebuildRetry.send(started, pending.copy(phase = RebuildRetryPhase.Started))
                is MutationResult.Failed -> rebuildRetry.send(started, pending.copy(phase = RebuildRetryPhase.Failed))
                MutationResult.Obsolete -> rebuildRetry.acted(pending)
            }
        }
    }

    /** Shows the change Today offers next, after this one's answer. */
    fun nextPlanChange() {
        planChangeAnswer = null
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
                    val change = result.value.change?.takeIf { result.value.status == PlanChangeResult.Status.APPLIED }
                    if (change == null) examChoiceFailedOn = on else examChoiceMade = ExamChoiceMade(on, change)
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
            val result = plans.undo(made.visit.goalId, made.change.id)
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

    /** Plan change insights accepted after their numbers moved, as they now stand: each asks again with today's. */
    var repricedInsights by mutableStateOf(mapOf<UUID, MemoryInsight>())
        private set

    fun answerInsight(
        insight: MemoryInsight,
        accepted: Boolean,
    ) {
        if (isAnsweringInsight) return
        isAnsweringInsight = true
        insightAnswers -= insight.id
        val started = visit

        viewModelScope.launch {
            val result = store.answerInsight(insight, accepted)
            isAnsweringInsight = false
            if (visit != started) return@launch
            val repriced = (result as? MutationResult.Done)?.value?.takeIf { accepted && it.status == MemoryInsight.Status.PENDING }
            val answer =
                when {
                    repriced != null -> null
                    result is MutationResult.Done -> if (accepted) InsightAnswer.Accepted else InsightAnswer.Dismissed
                    result is MutationResult.Failed -> InsightAnswer.Failed
                    else -> null
                }
            repricedInsights = if (repriced != null) repricedInsights + (insight.id to repriced) else repricedInsights - insight.id
            answer?.let { insightAnswers += insight.id to it }
        }
    }

    /** Goes by the saved answer, not the card, which may be older. */
    fun answer(
        suggestion: SuggestedGoal,
        accepted: Boolean,
        hasGoal: Boolean,
    ) {
        if (isAnswering) return
        isAnswering = true
        answerFailure.clear()
        val started = visit

        viewModelScope.launch {
            when (val result = store.answer(suggestion, accepted)) {
                is MutationResult.Done -> {
                    val answered = result.value
                    when {
                        accepted -> {
                            val route =
                                answered.courseId?.let { AppRoute.CourseStart(it.toString()) } ?: AppRoute.StartGoal(goal = answered.title)
                            this@TodayViewModel.route.send(started, TodayRoute(route))
                        }

                        !hasGoal -> {
                            this@TodayViewModel.route.send(started, TodayRoute(AppRoute.StartGoal()))
                        }
                    }
                }

                is MutationResult.Failed -> {
                    answerFailure.send(started, Unit)
                }

                MutationResult.Obsolete -> {}
            }
            isAnswering = false
        }
    }

    private fun run(
        read: TodayRead.Day,
        tap: TodayTap,
        write: suspend () -> MutationResult<AppRoute?>,
    ) {
        if (pending != null) return
        pending = tap
        tapFailure.clear()
        val started = visit

        viewModelScope.launch {
            val result = write()

            if (visit == started) {
                when (result) {
                    is MutationResult.Done -> {
                        result.value?.let { route.send(started, TodayRoute(it, read.today.goal.id, read.day.localDate)) }
                    }

                    is MutationResult.Failed -> {
                        tapFailure.send(started, tap)
                    }

                    MutationResult.Obsolete -> {}
                }
            }

            pending = null
        }
    }
}

/** A tap's destination; one made on a day opens only while Today still shows that goal and day. */
data class TodayRoute(
    val route: AppRoute,
    val goalId: UUID? = null,
    val localDate: kotlinx.datetime.LocalDate? = null,
)

enum class InsightAnswer { Accepted, Dismissed, Failed }

/** The goal and day a notice belongs to: an answer shows only on them. */
data class NoticeVisit(
    val goalId: UUID,
    val date: LocalDate,
)

fun TodayRead.Day.noticeVisit(): NoticeVisit = NoticeVisit(today.goal.id, day.localDate)

internal enum class RebuildRetryPhase { Pending, Started, Failed }

private data class RebuildRetry(
    val on: NoticeVisit,
    val phase: RebuildRetryPhase,
)

data class PlanChangeAnswer(
    val visit: NoticeVisit,
    val status: PlanChangeDecisionInput.Status,
    val change: PlanChange,
)

data class RepricedChange(
    val visit: NoticeVisit,
    val change: PlanChange,
)

data class FocusTestDismissed(
    val visit: NoticeVisit,
    val test: TodayFocusTest,
)

data class ExamChoiceMade(
    val visit: NoticeVisit,
    val change: PlanChange,
)

data class ExamOverAnswer(
    val goalId: UUID,
    val archive: Boolean,
)

/** The row at [position] was asked to be [skipped] (or put back) from its "⋯". */
data class SkipFocus(
    val position: Long,
    val skipped: Boolean,
)
