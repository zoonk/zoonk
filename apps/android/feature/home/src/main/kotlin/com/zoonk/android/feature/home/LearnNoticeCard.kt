package com.zoonk.android.feature.home

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.language.LanguagePracticeNotice
import com.zoonk.android.feature.onboarding.OnboardingStore
import com.zoonk.android.feature.research.SourceChangeNotice
import com.zoonk.android.feature.research.UploadRequestNotice
import com.zoonk.android.feature.stages.ExamChoiceButtons
import com.zoonk.android.feature.stages.ExamChoiceDescription
import com.zoonk.android.feature.stages.ExamChoicePicks
import com.zoonk.android.feature.stages.examChoiceQuestion
import com.zoonk.android.feature.stages.rememberExamChoicePicks
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Suggestion
import com.zoonk.android.ui.components.SuggestionAction
import com.zoonk.android.ui.components.SuggestionActions
import com.zoonk.android.ui.components.SuggestionDescription
import com.zoonk.android.ui.components.SuggestionHeader
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.SuggestionMainAction
import com.zoonk.android.ui.components.SuggestionMark
import com.zoonk.android.ui.components.SuggestionOpen
import com.zoonk.android.ui.components.SuggestionResult
import com.zoonk.android.ui.components.SuggestionSaveError
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.LanguageToday
import com.zoonk.api.models.LearnQuietRow
import com.zoonk.api.models.TodayFocusTest

/** What a notice needs from the screen: its read, the answers it saves, and where it leads. */
internal class LearnNoticeState(
    val read: LearnRead.Day,
    /** The read isn't one shown while a newer one loads, such as the stored day on a return from a lesson. */
    val settled: Boolean,
    val viewModel: LearnViewModel,
    val navigate: (AppRoute) -> Unit,
    val language: LanguageToday? = null,
    val onboarding: OnboardingStore? = null,
    val ticks: LearnNoticeTicks? = null,
)

/** What the learner ticked in a notice, kept above the panes: unfolding moves the notice to another one. */
internal class LearnNoticeTicks(
    val examChoice: MutableState<List<String>>,
    val examChecklist: MutableState<Set<ExamMoment.Checklist>>,
)

/**
 * The notice picked when Learn opened stays while the learner is here, so answering it shows what
 * the answer did; the next waits for the next visit.
 */
@Composable
internal fun LearnNotice(
    state: LearnNoticeState,
    layout: SuggestionLayout,
    onDismissed: () -> Unit = {},
) {
    val read = state.read
    val viewModel = state.viewModel
    val picked = if (read.learn.cover == com.zoonk.api.models.LearnCover.REBUILD) LearnQuietRow.Kind.REBUILD else read.learn.quiet?.kind
    val opens = state.settled || viewModel.isSavingExamChoice
    LaunchedEffect(read.learn.goal.id, read.week.today, picked, opens) {
        viewModel.holdNotice(read, picked, opens)
    }
    val hold = viewModel.heldNotice(read)

    when (hold?.kind ?: picked) {
        LearnQuietRow.Kind.EXAM_CHOICE -> {
            ExamChoiceNotice(state, layout)
        }

        LearnQuietRow.Kind.REBUILD -> {
            LearnRebuildRow(state)
        }

        LearnQuietRow.Kind.FOCUS_TEST -> {
            val dismissed = viewModel.focusTestDismissed?.takeIf { it.visit == read.noticeVisit() }
            (read.learn.focusTest ?: dismissed?.test)?.let { FocusTestNotice(it, dismissed != null, state, layout) }
        }

        LearnQuietRow.Kind.PRONUNCIATION -> {
            state.language?.let {
                LanguagePracticeNotice(read.learn.goal.id, it.pronunciation, layout, state.navigate)
            }
        }

        LearnQuietRow.Kind.SOURCE_CHANGE -> {
            read.learn.sourceChange?.let { SourceChangeNotice(it, layout) }
        }

        LearnQuietRow.Kind.UPLOAD_REQUEST -> {
            state.onboarding?.let {
                UploadRequestNotice(
                    read.learn.goal.id,
                    read.learn.uploadRequest,
                    it,
                    viewModel.visit,
                    layout,
                    onCreateAccount = { state.navigate(AppRoute.Login) },
                    onSubscribe = { state.navigate(AppRoute.Subscription) },
                    onDismissed = onDismissed,
                    onAnswering = { viewModel.holdNotice(read, LearnQuietRow.Kind.UPLOAD_REQUEST, opens = true) },
                    allowance = read.learn.allowance,
                )
            }
        }

        LearnQuietRow.Kind.MISTAKES,
        LearnQuietRow.Kind.RETURNING,
        LearnQuietRow.Kind.ALLOWANCE,
        LearnQuietRow.Kind.UNKNOWN_DEFAULT_OPEN_API,
        null,
        -> {}
    }
}

/** Equal options, so one under the other in their order, never one as the main answer. */
@Composable
private fun ExamChoiceNotice(
    state: LearnNoticeState,
    layout: SuggestionLayout,
) {
    val viewModel = state.viewModel
    val label = stringResource(R.string.learn_notice_exam_choice)
    val mark = SuggestionMark.Symbol(R.drawable.ic_signpost)
    val saving = viewModel.isSavingExamChoice
    val made = viewModel.examChoiceMade?.takeIf { it.visit == state.read.noticeVisit() }

    if (made != null) {
        val sentence = stringResource(R.string.learn_exam_choice_made, formatList(made.subjects, currentLocale()))
        val undo: (@Composable () -> Unit)? =
            if (made.canUndo) {
                {
                    SuggestionAction(
                        stringResource(R.string.learn_undo),
                        { viewModel.undoExamChoice(made) },
                        busy = saving,
                        secondary = true,
                        leadingIcon = { ButtonIcon(R.drawable.ic_undo) },
                    )
                }
            } else {
                null
            }

        Suggestion(
            label = label,
            summary = sentence,
            layout = layout,
            mark = mark,
            answered = true,
            failed = viewModel.examChoiceFailedOn == state.read.noticeVisit(),
            lineAction = undo,
        ) {
            SuggestionResult(sentence)
            undo?.let { SuggestionActions { it() } }
            if (viewModel.examChoiceFailedOn == state.read.noticeVisit()) SuggestionSaveError()
        }
        return
    }

    val choice = state.read.learn.examChoice ?: return
    val question = examChoiceQuestion(choice)
    val choose = { subjects: List<String> -> viewModel.chooseExamOption(state.read, choice.group, subjects) }

    Suggestion(
        label = label,
        summary = question,
        layout = layout,
        mark = mark,
        lineAction = { SuggestionOpen(stringResource(R.string.learn_exam_choice_choose)) },
    ) {
        SuggestionHeader(question)
        ExamChoiceDescription(choice)
        if (choice.take > 1) {
            ExamChoicePicks(
                choice,
                saving,
                onSave = choose,
                picks = state.ticks?.examChoice ?: rememberExamChoicePicks(choice),
            ) { save, enabled ->
                SuggestionMainAction(stringResource(R.string.plan_save), save, enabled, busy = saving)
            }
        } else {
            ExamChoiceButtons(choice, enabled = !saving, onChoose = choose)
        }
        if (viewModel.examChoiceFailedOn == state.read.noticeVisit()) SuggestionSaveError()
    }
}

private fun LearnViewModel.heldNotice(read: LearnRead.Day) =
    noticeHold?.takeIf { it.goalId == read.learn.goal.id && it.date == read.week.today }

/** The Focus test before the goal's first set is finished: "Not now" stops the suggestion for this goal. */
@Composable
private fun FocusTestNotice(
    test: TodayFocusTest,
    dismissed: Boolean,
    state: LearnNoticeState,
    layout: SuggestionLayout,
) {
    val viewModel = state.viewModel
    val result = if (dismissed) stringResource(R.string.focustest_suggestion_dismissed) else null
    val goalId = state.read.learn.goal.id

    Suggestion(
        label = stringResource(R.string.focustest_title),
        summary = result ?: stringResource(R.string.focustest_suggestion_line),
        layout = layout,
        mark = SuggestionMark.Symbol(R.drawable.ic_my_location),
        answered = result != null,
        lineAction = if (result != null) null else ({ SuggestionOpen() }),
    ) {
        SuggestionHeader(stringResource(R.string.focustest_find_focus))
        if (result != null) {
            SuggestionResult(result)
        } else {
            SuggestionDescription(stringResource(R.string.focustest_suggestion_body, formatMinutes(test.minutes.toInt(), currentLocale())))
            SuggestionActions {
                SuggestionMainAction(
                    text = stringResource(R.string.focustest_start),
                    onClick = {
                        close()
                        state.navigate(AppRoute.FocusTest(goalId.toString(), start = true))
                    },
                )
                SuggestionAction(
                    text = stringResource(R.string.focustest_not_now),
                    onClick = { viewModel.dismissFocusTest(state.read, test) },
                    busy = viewModel.isDismissingFocusTest,
                    secondary = true,
                )
            }
        }
        if (viewModel.focusTestFailedOn == state.read.noticeVisit()) SuggestionSaveError()
    }
}
