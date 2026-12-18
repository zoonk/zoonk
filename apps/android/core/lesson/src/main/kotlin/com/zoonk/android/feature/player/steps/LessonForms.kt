package com.zoonk.android.feature.player.steps

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.LessonPresentations
import com.zoonk.android.feature.player.LessonViewKey
import com.zoonk.android.feature.player.model.lessonDrawing
import com.zoonk.android.feature.player.name
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.richtext.RichTable
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.richtext.richLine
import com.zoonk.api.models.ChangeLessonPresentationRequest.Form
import com.zoonk.api.models.LessonFigureActivity
import com.zoonk.api.models.LessonFormContent
import com.zoonk.api.models.LessonPresentation
import com.zoonk.api.models.LessonPresentationAppliedInner
import kotlinx.coroutines.launch

val LocalLessonForms = compositionLocalOf<LessonForms?> { null }

class LessonForms(
    val view: LessonPresentation,
    val key: LessonViewKey,
    val store: LessonPresentations,
) {
    fun suppressesPicture(step: String) = view.suppressedPictureStepIds.orEmpty().any { it.toString() == step }

    fun applied(step: String) = view.applied?.firstOrNull { it.stepId.toString() == step }

    fun hasContent(step: String) =
        view.stepId.toString() == step && (view.available.isNotEmpty() || view.ready.isNotEmpty() || view.worldLine != null)

    fun forStep(step: String) = takeIf { view.stepId.toString() == step || applied(step) != null }
}

private fun Form.label() =
    when (this) {
        Form.CHART -> R.string.player_form_chart
        Form.CODE -> R.string.richtext_code
        Form.DIAGRAM -> R.string.player_form_diagram
        Form.EXPLORABLE -> R.string.player_form_explore
        Form.SCENE -> R.string.player_form_scene
        Form.TABLE -> R.string.player_form_table
        Form.TIMELINE -> R.string.player_form_timeline
        Form.WORKED_STEPS -> R.string.player_worked_example_steps
    }

private const val ORIGINAL = "original"

private val EXPLORABLE = Form.EXPLORABLE.value

/** One view a screen can flip to: [shown] names what it draws, [key] tells the lesson's own drawing from a redrawn one. */
internal class FormEntry(
    val key: String,
    val form: String,
    val shown: String,
    val ready: LessonFormContent? = null,
    val applied: LessonPresentationAppliedInner? = null,
) {
    val hasContent get() = ready != null || applied != null
}

/** A drawing the learner changes with sliders is named Explore, whatever form asked for it. */
private fun shownForm(
    form: String,
    explore: LessonFigureActivity?,
) = if (explore is LessonFigureActivity.LessonFigureActivityFormulaModelValue) EXPLORABLE else form

/**
 * Main's `listForms`: the lesson's own drawing stays among the flips even when a drawing of the same form replaced it, and two
 * views that would carry the same name keep one, the one on screen ([selected]) or else the first.
 */
internal fun listForms(
    view: LessonPresentation?,
    applied: LessonPresentationAppliedInner?,
    selected: String?,
): List<FormEntry> {
    val entries =
        buildList {
            view?.original?.let { add(FormEntry(ORIGINAL, it.value, it.value)) }
            applied?.let { add(FormEntry(it.form.value, it.form.value, shownForm(it.form.value, it.explore), applied = it)) }
            view?.ready.orEmpty().forEach { item ->
                val name = item.name ?: return@forEach
                if (name == applied?.form?.value) return@forEach
                val explore = (item as? LessonFormContent.LessonFormContentExploreFormValue)?.value?.explore
                add(FormEntry(name, name, shownForm(name, explore), ready = item))
            }
            view?.available.orEmpty().forEach { add(FormEntry(it.value, it.value, it.value)) }
        }
    val kept = mutableListOf<FormEntry>()
    for (entry in entries.sortedByDescending { it.key == selected }) {
        if (kept.none { it.key == entry.key || it.shown == entry.shown }) kept += entry
    }
    return entries.filter { it in kept }
}

@Composable
internal fun LessonFormView(
    forms: LessonForms?,
    step: String,
    cantListen: Boolean,
    navigator: AppNavigator,
    original: @Composable () -> Unit,
) {
    if (forms == null) return original()
    val view = forms.view.takeIf { it.stepId.toString() == step }
    val applied = forms.applied(step)
    val stepId = view?.stepId ?: applied?.stepId ?: return original()
    val scope = rememberCoroutineScope()
    var pick by rememberSaveable(step, applied?.changeId) { mutableStateOf<String?>(null) }
    var pending by remember(step, applied?.changeId) { mutableStateOf<String?>(null) }
    var failed by remember(step, applied?.changeId) { mutableStateOf(false) }
    val lead = view?.lead?.value?.let { if (it == view.original?.value) ORIGINAL else it }
    val selected = pick ?: applied?.form?.value ?: lead
    val entries = listForms(view, applied, selected)
    val options = entries.filter { it.key != selected }
    if (options.isNotEmpty()) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.End)) {
            for (entry in options) {
                val form = Form.entries.firstOrNull { it.value == entry.form } ?: continue
                val label = (Form.entries.firstOrNull { it.value == entry.shown } ?: form).label()
                TextButton(
                    enabled = pending == null,
                    busy = pending == entry.key,
                    leadingIcon = { ButtonIcon(R.drawable.ic_swap_horiz) },
                    size = ButtonSize.Small,
                    onClick = {
                        if (pending == null) {
                            scope.launch {
                                failed = false
                                if (!entry.hasContent && entry.key != ORIGINAL) {
                                    pending = entry.key
                                    val prepared = forms.store.prepare(forms.key, stepId, form)
                                    pending = null
                                    if (!prepared) {
                                        failed = true
                                        return@launch
                                    }
                                }
                                pick = entry.key
                                forms.store.picked(forms.key, stepId, form)
                            }
                        }
                    },
                ) { Text(stringResource(label)) }
            }
        }
    }
    val shown = entries.find { it.key == selected }
    val holder = rememberSaveableStateHolder()
    holder.SaveableStateProvider(shown?.applied?.changeId?.toString() ?: selected ?: step) {
        val appliedHere = shown?.applied
        if (appliedHere != null) {
            AppliedDrawing(appliedHere, step, cantListen, navigator)
        } else {
            when (val content = shown?.ready) {
                is LessonFormContent.LessonFormContentExploreFormValue -> {
                    val drawing = remember(content) { lessonDrawing(content.value.explore) }
                    if (drawing != null) ExploredActivityCanvas(drawing, cantListen, step, navigator) else original()
                }

                is LessonFormContent.LessonFormContentFormSceneValue -> {
                    RichText(content.value.scene)
                }

                is LessonFormContent.LessonFormContentFormStepsValue -> {
                    content.value.steps.forEachIndexed { index, line ->
                        RichText("${index + 1}. $line")
                    }
                }

                is LessonFormContent.LessonFormContentFormTableValue -> {
                    val table = content.value.table
                    RichTable(
                        List(table.headings.size) { null },
                        table.headings.map { richLine(it) },
                        table.rows.map { row -> row.map { richLine(it) } },
                    )
                }

                else -> {
                    original()
                }
            }
        }
    }
    if (failed) {
        Text(
            stringResource(R.string.player_form_unavailable),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            style = MaterialTheme.typography.bodySmall,
        )
    }
    view?.worldLine?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
}

@Composable
internal fun AppliedDrawing(
    applied: LessonPresentationAppliedInner,
    step: String,
    cantListen: Boolean,
    navigator: AppNavigator,
) {
    val drawing = remember(applied) { lessonDrawing(applied.explore) }
    if (drawing != null) ExploredActivityCanvas(drawing, cantListen, step, navigator)
}
