package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.feature.language.ReadingScriptStore
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.VisitOf
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.Plan

@Composable
internal fun planEdits(
    viewModel: PlanViewModel,
    onCreateAccount: () -> Unit,
    onChooseFocus: () -> Unit,
): PlanEdits {
    val pending by viewModel.pending.collectAsStateWithLifecycle()
    val asked by viewModel.asked.collectAsStateWithLifecycle()
    val failed = viewModel.failed
    val latest by viewModel.latest.collectAsStateWithLifecycle()
    val changes by viewModel.changes.collectAsStateWithLifecycle()
    val sheetAnswers by viewModel.sheetAnswers.collectAsStateWithLifecycle()
    val sheetRefusals by viewModel.sheetRefusals.collectAsStateWithLifecycle()
    val basesAdvice by viewModel.basesAdvice.collectAsStateWithLifecycle()
    return PlanEdits(
        pending = pending,
        asked = asked,
        failed = failed,
        latest = latest,
        changes = changes,
        change = viewModel::change,
        decideProposal = viewModel::decideProposal,
        undo = viewModel::undo,
        addingBack = viewModel.addingBack,
        addBackFailure = viewModel.addBackFailure,
        addBack = viewModel::addBack,
        setRegion = viewModel::setRegion,
        setReadingScript = viewModel::setReadingScript,
        setContentCountry = viewModel::setContentCountry,
        setAudience = viewModel::setAudience,
        retryAudienceRebuild = viewModel::retryAudienceRebuild,
        retryRebuild = viewModel::retryRebuild,
        createAccount = onCreateAccount,
        chooseFocus = onChooseFocus,
        chooseExamOption = viewModel::chooseExamOption,
        preview = viewModel::preview,
        basesAdvice = basesAdvice,
        askBasesAdvice = viewModel::askBasesAdvice,
        sheetAnswers = sheetAnswers,
        sheetRefusals = sheetRefusals,
        outcomes = viewModel.outcomes,
    )
}

@Composable
internal fun PlanEditSheets(
    page: PlanEditorState,
    edits: PlanEdits,
    choosingFocus: Boolean,
    closeFocus: () -> Unit,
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
}

@Composable
fun rememberGoalPlanEditor(
    goal: PathGoal,
    plan: Plan,
    plans: PlanStore,
    readingScripts: ReadingScriptStore?,
    navigator: AppNavigator,
): (PlanSection) -> Unit =
    key(goal.id) {
        val model = viewModel(key = "plan-editor-${goal.id}") { PlanViewModel(plans, goal.id, scripts = readingScripts) }
        VisitOf(model.visit)
        var section by rememberSaveable { mutableStateOf<PlanSection?>(null) }
        var choosingFocus by rememberSaveable { mutableStateOf(false) }
        section?.let { editingAt ->
            val page = goal.editorState(plan)
            val edits =
                planEdits(model, onCreateAccount = {
                    section = null
                    navigator.open(AppRoute.Login)
                }) { choosingFocus = true }
            PlanEditor(page, edits, editingAt, onDismiss = {
                section = null
                choosingFocus = false
            })
            PlanEditSheets(
                page,
                edits,
                choosingFocus = choosingFocus,
                closeFocus = { choosingFocus = false },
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
