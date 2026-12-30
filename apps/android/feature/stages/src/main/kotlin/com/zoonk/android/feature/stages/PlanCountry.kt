package com.zoonk.android.feature.stages

import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import com.zoonk.android.R
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.CountrySheet
import com.zoonk.android.ui.components.ListRow
import com.zoonk.api.models.GoalContentCountry

/**
 * The Adjust plan row, as the language's: the content country, the lesson language when core
 * discloses one, and Change. A new country rebuilds the plan, so it asks first; the old plan stays
 * until the new one saves, and the editor closes the question once the server has it.
 */
@Composable
internal fun ContentCountryRow(
    page: PlanEditorState,
    country: GoalContentCountry,
    drafts: EditorDrafts,
    onPick: (String) -> Unit,
    pending: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
) {
    // A failed save closes the question it answered, and the picker shows the error with the old country still picked.
    LaunchedEffect(failed) { if (failed && drafts.countryAsked?.sent == true) drafts.countryAsked = null }

    ListRow(
        headline = { Text(stringResource(R.string.country_label)) },
        supporting = { Text(country.name) },
        trailing = { Text(stringResource(R.string.onboarding_aim_change)) },
        chevron = false,
        onClick = { drafts.picking = PlanPicker.Country },
        modifier = modifier,
    )
    if (drafts.picking == PlanPicker.Country) {
        CountrySheet(
            title = stringResource(R.string.onboarding_variety_title),
            suggested = page.suggestedCountries,
            language = page.language,
            selected = country.code,
            onPick = { choice: CountryChoice? -> choice?.let { drafts.countryAsked = CountryAsked(it.code, it.name) } },
            onDismiss = { drafts.picking = null },
            pending = pending,
            failed = failed,
        )
    }
    drafts.countryAsked?.let { asked ->
        PlanChangeDialog(
            title = stringResource(R.string.country_change_title),
            confirmLabel = stringResource(R.string.country_change_confirm),
            pending = pending,
            onConfirm = {
                drafts.countryAsked = asked.copy(sent = true)
                onPick(asked.code)
            },
            onCancel = { drafts.countryAsked = null },
        ) {
            Text(stringResource(R.string.country_change_body, asked.name), Modifier.verticalScroll(rememberScrollState()))
        }
    }
}

/** The read-only country rows, where Adjust plan is the only place a phone lists the plan's settings: a foreign exam's country, a general course's examples. */
@Composable
internal fun CountryFacts(
    page: PlanEditorState,
    modifier: Modifier = Modifier,
) {
    page.contentCountry?.takeIf { page.editableCountry == null }?.let { country ->
        val label = if (country.kind == GoalContentCountry.Kind.EXAM) R.string.country_exam_label else R.string.country_label
        ListRow(headline = { Text(stringResource(label)) }, supporting = { Text(country.name) }, modifier = modifier)
    }
    page.examplesCountry?.let { examples ->
        ListRow(
            headline = { Text(stringResource(R.string.country_label)) },
            supporting = { Text(examples) },
            modifier = modifier,
        )
    }
}
