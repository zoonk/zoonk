package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.produceState
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll

/**
 * Main's `PlanAim`: how far a language course goes, its choices on the editor itself, each dated by previewing its
 * change. Only a tap applies one.
 */
@Composable
internal fun PlanAimChoices(
    page: PlanEditorState,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    val languageAim = page.plan.languageAim ?: return
    val aim = languageAim.aim?.value ?: return
    if (languageAim.choices.isEmpty()) return
    val dates by produceState<Map<String, PlanForecast?>>(emptyMap(), page.plan) {
        value = emptyMap()
        value =
            languageAim.choices
                // A half band's own date isn't any choice's: previewing its band would plan another target.
                .filterNot { it.aim.value == aim && languageAim.label != null && languageAim.label != aim }
                .map { choice ->
                    async {
                        val preview = edits.preview(listOf(PlanOp.Aim(choice.aim.value)))
                        choice.aim.value to preview?.takeIf { it.ready }?.forecast
                    }
                }.awaitAll()
                .toMap()
    }
    val asked =
        edits
            .asked(PlanPart.Aim)
            .filterIsInstance<PlanOp.Aim>()
            .firstOrNull()
            ?.aim
    val pending = edits.isPending(PlanPart.Aim)
    val title = languageAimTitle(LocalResources.current, languageAim.targetLanguage, currentLocale())

    LanguageSection(title, modifier, failed = edits.hasFailed(PlanPart.Aim)) {
        ChoiceList(
            choices =
                languageAim.choices.map { choice ->
                    val value = choice.aim.value
                    Choice(
                        value,
                        listOfNotNull(if (value == aim) languageAim.label ?: aim else value, languageAimName(value)).factsLine(),
                        aimAround(dates[value]),
                    )
                },
            value = asked ?: aim,
            label = title,
            readOnly = pending,
            busyValue = asked.takeIf { pending },
            onChange = { next -> if (next != aim) edits.change(PlanPart.Aim, listOf(PlanOp.Aim(next)), null) },
        )
    }
}

/**
 * Main's `PlanLanguageFocus`: what a language plan practices most, under its level. Each choice says when the plan
 * would end with it only when the two differ: the same month under both says nothing to choose by.
 */
@Composable
internal fun PlanLanguageFocus(
    page: PlanEditorState,
    edits: PlanEdits,
    modifier: Modifier = Modifier,
) {
    val focus = page.plan.languageFocus?.value ?: return
    val ends by produceState<Map<String, PlanForecast?>>(emptyMap(), page.plan) {
        value = emptyMap()
        value =
            LANGUAGE_FOCUSES
                .map { choice ->
                    async {
                        val preview = edits.preview(listOf(PlanOp.LanguageFocus(choice)))
                        choice to preview?.takeIf { it.ready }?.forecast
                    }
                }.awaitAll()
                .toMap()
    }
    val conversation = aimAround(ends[CONVERSATION])
    val balanced = aimAround(ends[BALANCED])
    val dates =
        if (conversation != null && balanced != null && conversation != balanced) {
            mapOf(CONVERSATION to conversation, BALANCED to balanced)
        } else {
            emptyMap()
        }
    val asked =
        edits
            .asked(PlanPart.LanguageFocus)
            .filterIsInstance<PlanOp.LanguageFocus>()
            .firstOrNull()
            ?.focus
    val pending = edits.isPending(PlanPart.LanguageFocus)

    LanguageSection(stringResource(R.string.plan_focus_title), modifier, failed = edits.hasFailed(PlanPart.LanguageFocus)) {
        LanguageFocusChoices(
            value = asked ?: focus,
            callsRequirePlus = page.plan.access.callsRequirePlus == true,
            onPick = { next -> if (next != focus) edits.change(PlanPart.LanguageFocus, listOf(PlanOp.LanguageFocus(next)), null) },
            pending = pending,
            busyValue = asked,
            dates = dates,
        )
    }
}

@Composable
private fun LanguageSection(
    title: String,
    modifier: Modifier,
    failed: Boolean,
    content: @Composable () -> Unit,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        SectionLabel(title)
        content()
        if (failed) SaveFailedText()
    }
}
