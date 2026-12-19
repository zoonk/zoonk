package com.zoonk.android.feature.plan

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel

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
