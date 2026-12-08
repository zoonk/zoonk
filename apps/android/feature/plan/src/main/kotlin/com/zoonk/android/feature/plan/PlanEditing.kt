package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.data.WritingWaits
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.Goal
import com.zoonk.api.models.Plan

@Composable
internal fun planEdits(
    viewModel: PlanViewModel,
    onChooseFocus: () -> Unit,
    onStudyEverything: () -> Unit,
): PlanEdits {
    val pending by viewModel.pending.collectAsStateWithLifecycle()
    val asked by viewModel.asked.collectAsStateWithLifecycle()
    val failed = viewModel.failed
    val latest by viewModel.latest.collectAsStateWithLifecycle()
    val changes by viewModel.changes.collectAsStateWithLifecycle()
    val sheetAnswers by viewModel.sheetAnswers.collectAsStateWithLifecycle()
    val timeToCover by viewModel.timeToCover.collectAsStateWithLifecycle()
    val basesAdvice by viewModel.basesAdvice.collectAsStateWithLifecycle()
    return PlanEdits(
        pending = pending,
        asked = asked,
        failed = failed,
        latest = latest,
        changes = changes,
        change = viewModel::change,
        undo = viewModel::undo,
        setRegion = viewModel::setRegion,
        setReadingScript = viewModel::setReadingScript,
        setContentCountry = viewModel::setContentCountry,
        setAudience = viewModel::setAudience,
        retryAudienceRebuild = viewModel::retryAudienceRebuild,
        retryCountryRebuild = viewModel::retryCountryRebuild,
        timeToCover = timeToCover,
        findTimeToCover = viewModel::findTimeToCover,
        chooseFocus = onChooseFocus,
        studyEverything = onStudyEverything,
        chooseExamOption = viewModel::chooseExamOption,
        chooseTools = viewModel::chooseTools,
        setupLessons = viewModel.setupLessons,
        preview = viewModel::preview,
        basesAdvice = basesAdvice,
        askBasesAdvice = viewModel::askBasesAdvice,
        sheetAnswers = sheetAnswers,
        outcomes = viewModel.outcomes,
    )
}

@Composable
internal fun PlanEditSheets(
    page: PlanEditorState,
    edits: PlanEdits,
    viewModel: PlanViewModel,
    choosingFocus: Boolean,
    studyingEverything: Boolean,
    closeFocus: () -> Unit,
    closeEverything: () -> Unit,
    onFocusTest: () -> Unit,
) {
    if (choosingFocus) {
        ChooseFocusSheet(
            page = page,
            edits = edits,
            onFocusTest = {
                closeFocus()
                onFocusTest()
            },
            onDismiss = closeFocus,
        )
    }

    if (studyingEverything) {
        val preview by viewModel.preview.collectAsStateWithLifecycle()
        StudyEverythingSheet(
            page = page,
            edits = edits,
            preview = preview,
            onPreview = { viewModel.requestPreview(page.plan, it) },
            onDismiss = closeEverything,
        )
    }
}

@Composable
fun rememberGoalPlanEditor(
    goal: Goal,
    plan: Plan,
    plans: PlanStore,
    writingWaits: WritingWaits,
    readingScripts: ReadingScriptStore?,
    navigator: AppNavigator,
): (PlanSection) -> Unit =
    key(goal.id) {
        val model = viewModel(key = "plan-editor-${goal.id}") { PlanViewModel(plans, goal.id, writingWaits, scripts = readingScripts) }
        VisitOf(model.visit)
        var section by rememberSaveable { mutableStateOf<PlanSection?>(null) }
        var choosingFocus by rememberSaveable { mutableStateOf(false) }
        var studyingEverything by rememberSaveable { mutableStateOf(false) }
        section?.let { editingAt ->
            val page = goal.editorState(plan)
            val edits = planEdits(model, { choosingFocus = true }, { studyingEverything = true })
            PlanEditor(page, edits, editingAt, onDismiss = {
                section = null
                choosingFocus = false
                studyingEverything = false
            })
            PlanEditSheets(
                page,
                edits,
                model,
                choosingFocus = choosingFocus,
                studyingEverything = studyingEverything,
                closeFocus = { choosingFocus = false },
                closeEverything = { studyingEverything = false },
                onFocusTest = {
                    section = null
                    navigator.open(AppRoute.FocusTest(goal.id.toString()))
                },
            )
        }

        return@key { editingAt ->
            model.forgetLatest()
            section = editingAt
        }
    }
