package com.zoonk.android.feature.plan

import android.content.res.Resources
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.varietyName
import com.zoonk.android.ui.format.varietyNameInSentence
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.RegionChoice
import com.zoonk.api.models.ScriptChoice
import java.util.Locale

/** A language goal's country, null until the learner chooses one, among those its language lists. */
@Immutable
data class Variety(
    val language: String,
    val region: String?,
    val choices: List<RegionChoice>,
) {
    val taughtRegion: String? get() = choices.firstOrNull { it.taught }?.code
}

/** Says that only the buddy and practice calls follow a country other than the one lessons teach. */
fun varietyNote(
    resources: Resources,
    locale: Locale,
    language: String,
    region: String?,
    taughtRegion: String?,
): String? {
    if (region == null || taughtRegion == null || region == taughtRegion) return null
    return resources.getString(
        R.string.onboarding_variety_note,
        varietyNameInSentence(language, region, locale),
        varietyNameInSentence(language, taughtRegion, locale),
    )
}

/** The Adjust plan row, as the aim's: the language, with its country once chosen, and Change; the editor closes its picker once saved. */
@Composable
internal fun VarietyRow(
    variety: Variety,
    drafts: EditorDrafts,
    onPick: (String?) -> Unit,
    pending: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
) {
    ListRow(
        headline = { Text(stringResource(R.string.onboarding_row_language)) },
        supporting = { Text(varietyName(variety.language, variety.region, currentLocale())) },
        trailing = { Text(stringResource(R.string.onboarding_aim_change)) },
        chevron = false,
        onClick = { drafts.picking = PlanPicker.Variety },
        modifier = modifier,
    )
    if (drafts.picking == PlanPicker.Variety) {
        VarietySheet(variety, onDismiss = { drafts.picking = null }, onPick = onPick, pending, failed)
    }
}

/** The countries to choose from, "No preference" first; choosing one saves it. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VarietySheet(
    variety: Variety,
    onDismiss: () -> Unit,
    onPick: (String?) -> Unit,
    pending: Boolean = false,
    failed: Boolean = false,
) {
    val title = stringResource(R.string.onboarding_variety_title)
    val locale = currentLocale()
    val note = varietyNote(LocalResources.current, locale, variety.language, variety.region, variety.taughtRegion)
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val choices =
        listOf(Choice(NO_REGION, stringResource(R.string.onboarding_variety_none))) +
            variety.choices.map { Choice(it.code, it.name) }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
            // A language's countries run past the screen, so the error shows up here, where the learner is reading.
            Text(
                note ?: stringResource(
                    R.string.onboarding_variety_description,
                    varietyNameInSentence(variety.language, variety.taughtRegion, locale),
                ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            if (failed) {
                Text(
                    stringResource(R.string.onboarding_save_failed),
                    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            ChoiceList(
                choices = choices,
                value = variety.region ?: NO_REGION,
                label = title,
                readOnly = pending,
                busyValue = picked.takeIf { pending },
                onChange = {
                    if (it == (variety.region ?: NO_REGION)) {
                        onDismiss()
                    } else {
                        picked = it
                        onPick(it.ifEmpty { null })
                    }
                },
            )
        }
    }
}

/**
 * Beside the language's country in Adjust plan, for a language read in two alphabets: each option a greeting written its
 * way, the alphabet's name under it. A tap saves it, and everything of the language comes back written that way.
 */
@Composable
internal fun ReadingScriptChoice(
    choices: List<ScriptChoice>,
    selected: ReadingScript?,
    onPick: (ReadingScript) -> Unit,
    pending: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.language_reading_script))
        ReadingScriptList(choices, selected, onPick, pending)
        if (failed) SaveFailedText()
    }
}

/** The alphabets a language is read in, each a greeting written its way (Здраво, Zdravo); the one being saved stays busy. */
@Composable
fun ReadingScriptList(
    choices: List<ScriptChoice>,
    selected: ReadingScript?,
    onPick: (ReadingScript) -> Unit,
    pending: Boolean,
) {
    var picked by rememberSaveable { mutableStateOf<ReadingScript?>(null) }

    ChoiceList(
        choices = choices.map { Choice(it.code, it.sample, description = it.name) },
        value = selected,
        label = stringResource(R.string.language_reading_script),
        readOnly = pending,
        busyValue = picked.takeIf { pending },
        onChange = {
            if (it != selected) {
                picked = it
                onPick(it)
            }
        },
    )
}

/** "No preference" in the list, sent as null. */
private const val NO_REGION = ""
