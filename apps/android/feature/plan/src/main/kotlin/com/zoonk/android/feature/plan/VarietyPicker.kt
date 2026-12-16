package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.varietyName
import com.zoonk.api.models.ReadingScript
import com.zoonk.api.models.ScriptChoice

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
