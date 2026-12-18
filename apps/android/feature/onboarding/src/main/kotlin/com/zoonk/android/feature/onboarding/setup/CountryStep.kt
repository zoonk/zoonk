package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.country.CountryChoice
import com.zoonk.android.feature.country.CountrySheet
import com.zoonk.android.feature.country.choices
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.feature.onboarding.LocalOnboardingAnnounce
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.bleed
import com.zoonk.api.models.PathOnboardingAnswerInput
import com.zoonk.api.models.PathOnboardingAnswerInputContentCountry
import com.zoonk.api.models.PathOnboardingContentCountry
import java.util.Locale

/**
 * Which country a country-dependent course is about, or for an [exam], whose exam it is, since
 * another country's exam of the same name is another exam. A tap
 * only picks, and Continue saves it, since a mis-tap would build a course for the wrong country; Skip
 * saves none, so the goal follows its language's own country, and an exam plans from its name alone.
 */
@Composable
internal fun ColumnScope.CountryStep(
    subject: String,
    country: PathOnboardingContentCountry,
    exam: Boolean,
    language: String,
    pending: Boolean,
    onAnswer: (PathOnboardingAnswerInput) -> Unit,
    given: PathOnboardingAnswerInput? = null,
) {
    var picked by rememberSaveable(stateSaver = ChoiceSaver) {
        val initial =
            if (given is PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue) {
                given.value.country?.let { code ->
                    CountryChoice(
                        code,
                        Locale
                            .Builder()
                            .setRegion(code)
                            .build()
                            .getDisplayCountry(Locale.forLanguageTag(language)),
                    )
                }
            } else {
                country.picked?.let { CountryChoice(it.code, it.name) }
            }
        mutableStateOf(initial)
    }
    var choosing by rememberSaveable { mutableStateOf(false) }
    val suggested = country.suggested.choices()
    val listed =
        suggested.ifEmpty { listOfNotNull(country.defaultCountry?.let { CountryChoice(it.code, it.name) }) }
    // A country from the full list comes back as the list's first row, picked.
    val shown = listOfNotNull(picked?.takeIf { pick -> listed.none { it.code == pick.code } }) + listed
    val announce = LocalOnboardingAnnounce.current
    val resources = LocalResources.current
    val title = stringResource(R.string.onboarding_variety_title)
    val answer = { code: String? ->
        onAnswer(
            PathOnboardingAnswerInput.PathOnboardingAnswerInputContentCountryValue(
                PathOnboardingAnswerInputContentCountry(PathOnboardingAnswerInputContentCountry.Question.CONTENT_COUNTRY, code),
            ),
        )
    }

    StepForm(
        title = stringResource(if (exam) R.string.onboarding_country_title_exam else R.string.onboarding_country_title),
        why = if (exam) stringResource(R.string.onboarding_why_country_exam) else null,
        description = if (exam) null else stringResource(R.string.onboarding_country_description),
        subject = subject,
        canContinue = picked != null,
        pending = pending,
        onContinue = { picked?.let { answer(it.code) } },
        // An exam can't be planned without its country, so it's never skipped, as web's step.
        onSkip = if (exam) null else ({ answer(null) }),
    ) {
        Column {
            ChoiceList(
                choices = shown.map { Choice(it.code, it.name) },
                value = picked?.code,
                label = title,
                onChange = { code -> picked = shown.first { it.code == code } },
                readOnly = pending,
            )
            HorizontalDivider(Modifier.padding(horizontal = LIST_ITEM_INSET).bleed(LIST_ITEM_INSET))
            ListRow(
                headline = { Text(stringResource(R.string.onboarding_country_other)) },
                onClick = { choosing = true },
                enabled = !pending,
                modifier = Modifier.bleed(LIST_ITEM_INSET),
            )
        }
    }

    if (choosing) {
        CountrySheet(
            title = title,
            suggested = suggested,
            language = language,
            selected = picked?.code,
            onPick = { choice ->
                picked = choice
                choosing = false
                // TalkBack's focus goes back to "Another country", and the notice may not change, so say what was picked.
                choice?.let { announce(resources.getString(R.string.onboarding_you_picked, it.name)) }
            },
            onDismiss = { choosing = false },
        )
    }
}

private val ChoiceSaver =
    listSaver<CountryChoice?, String?>(
        save = { listOf(it?.code, it?.name, it?.home?.toString()) },
        restore = { (code, name, home) ->
            if (code == null || name == null) null else CountryChoice(code, name, home == "true")
        },
    )
