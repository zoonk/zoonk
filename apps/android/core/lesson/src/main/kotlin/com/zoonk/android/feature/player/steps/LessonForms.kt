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
    fun applied(step: String) = view.applied?.firstOrNull { it.stepId.toString() == step }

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
    val ready = view?.ready.orEmpty().associateBy { it.name }
    val names = listOfNotNull(view?.original?.value, applied?.form?.value) + ready.keys + view?.available.orEmpty().map { it.value }
    val scope = rememberCoroutineScope()
    var pick by rememberSaveable(step, applied?.changeId) { mutableStateOf<String?>(null) }
    var pending by remember(step, applied?.changeId) { mutableStateOf<Form?>(null) }
    var failed by remember(step, applied?.changeId) { mutableStateOf(false) }
    val selected = pick ?: applied?.form?.value ?: view?.lead?.value ?: view?.original?.value
    val options = names.distinct().filterNotNull().filter { it != selected }
    if (options.isNotEmpty()) {
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.End)) {
            for (name in options) {
                val form = Form.entries.firstOrNull { it.value == name } ?: continue
                val label = form.label()
                TextButton(
                    enabled = pending == null,
                    busy = pending == form,
                    leadingIcon = { ButtonIcon(R.drawable.ic_swap_horiz) },
                    size = ButtonSize.Small,
                    onClick = {
                        if (pending == null) {
                            scope.launch {
                                failed = false
                                if (name != applied?.form?.value && name !in ready && name != view?.original?.value) {
                                    pending = form
                                    val prepared = forms.store.prepare(forms.key, stepId, form)
                                    pending = null
                                    if (!prepared) {
                                        failed = true
                                        return@launch
                                    }
                                }
                                pick = name
                                forms.store.picked(forms.key, stepId, form)
                            }
                        }
                    },
                ) { Text(stringResource(label)) }
            }
        }
    }
    val holder = rememberSaveableStateHolder()
    val appliedHere = applied?.takeIf { it.form.value == selected }
    holder.SaveableStateProvider(appliedHere?.changeId?.toString() ?: selected ?: step) {
        if (appliedHere != null) {
            AppliedDrawing(appliedHere, step, cantListen, navigator)
        } else {
            when (val content = ready[selected]) {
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
