package com.zoonk.android.feature.plan

import androidx.compose.runtime.Stable
import com.zoonk.android.data.Visit
import com.zoonk.api.models.PlanChange
import java.util.UUID

internal data class ProposalDecision(
    val change: PlanChange,
    val deciding: Boolean = false,
    val failed: Boolean = false,
    val repriced: Boolean = false,
)

/** Who asked for a plan save, which decides what its answer does besides changing the plan. */
internal sealed interface PlanAsker {
    /** A sheet's [opening], which shows what its save did ([PlanViewModel.sheetAnswers]). */
    data class Sheet(
        val opening: UUID,
    ) : PlanAsker

    /** A suggestion the learner applied: it shows its answer with Undo, or that it didn't save. */
    data class Suggestion(
        val item: SlotItem,
    ) : PlanAsker

    /** An exam choice made from its suggestion, which shows the change it applied. */
    data class SuggestedChoice(
        val item: SlotItem.Choice,
    ) : PlanAsker

    /** A save whose failure the app's snackbar says. */
    data object SaysFailure : PlanAsker
}

/**
 * What a plan save leads to on whatever asked, held for that asker's visit: the Plan's, or an
 * opening inside it, which ends when it closes, so what it asked never reaches a later opening.
 */
@Stable
internal class PlanOutcomes(
    visit: Visit = Visit(),
    endTools: () -> Unit = {},
) {
    /** The Adjust plan editor's opening, whose pickers open inside it: it ends when the editor closes. */
    val editor = visit.opening()

    val tools = editor.opening(endTools)

    /** The suggestion slot's item while its sheet or panel shows: it ends when that goes. */
    val suggestion = visit.opening()

    /** The language's country picker inside the editor while it shows. */
    val varietyPicker = editor.opening()

    /** The content country's picker, with its question, inside the editor while it shows. */
    val countryPicker = editor.opening()

    /** The editor's parts whose change didn't save, while the editor opening that asked lasts. */
    val failedParts = editor.outcome<Set<PlanPart>>()

    /** A save that didn't, said in the app's snackbars, since the bar or menu that asked can be gone by then. */
    val saveFailed = visit.outcome<Unit>()

    /** The language's country saved: its picker closes. */
    val regionSaved = varietyPicker.outcome<Unit>()

    /** The content country saved: its question and picker close. */
    val countrySaved = countryPicker.outcome<Unit>()

    val audienceSaved = editor.outcome<Unit>()

    val proposals = visit.outcome<Map<UUID, ProposalDecision>>()
}
