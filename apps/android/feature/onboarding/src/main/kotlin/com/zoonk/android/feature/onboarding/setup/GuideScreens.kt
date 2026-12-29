package com.zoonk.android.feature.onboarding.setup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.stages.levelTestName
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.QuietAction
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.scaffold.BarError

/** Which of an intro's two buttons was pressed, so only it spins. */
private enum class IntroPress { Later, Now }

/**
 * Main's About-you intro: the true count of the questions left, what they're about and why, then "Later, in Settings"
 * (which skips them, Settings keeps them) or "Answer now".
 */
@Composable
internal fun ColumnScope.AboutYouIntro(
    count: Int,
    pending: Boolean,
    onLater: () -> Unit,
    onNow: () -> Unit,
) {
    val locale = currentLocale()
    SetupContent {
        StepHeading(stringResource(R.string.onboarding_about_you_title), why = stringResource(R.string.onboarding_about_you_why))
        Column(Modifier.semantics(mergeDescendants = true) {}) {
            Readout(formatNumber(count.toDouble(), locale))
            Text(
                pluralStringResource(R.plurals.onboarding_about_you_count, count),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            listOf(
                R.drawable.ic_work to R.string.onboarding_about_you_work,
                R.drawable.ic_headphones to R.string.onboarding_about_you_enjoy,
                R.drawable.ic_psychology to R.string.onboarding_about_you_learning,
            ).forEachIndexed { index, (icon, words) ->
                if (index > 0) ListDivider()
                ListRow(headline = { Text(stringResource(words)) }, leading = { MarkIcon(icon) })
            }
        }
        IntroActions(
            pending = pending,
            later = stringResource(R.string.onboarding_about_you_later),
            now = stringResource(R.string.onboarding_about_you_now),
            onLater = onLater,
            onNow = onNow,
        )
    }
}

/**
 * Main's level-test offer, inside Personalize: a language goal's short test that finds the lessons the learner can skip,
 * how long it takes, then Skip or "Start test". Skipping starts at the beginning.
 */
@Composable
internal fun ColumnScope.LevelTestOffer(
    languageName: String,
    targetLanguage: String,
    minutes: Int?,
    questions: Int?,
    pending: Boolean,
    onSkip: () -> Unit,
    onStart: () -> Unit,
    failed: Boolean = false,
) {
    val locale = currentLocale()
    SetupContent {
        StepHeading(
            stringResource(R.string.onboarding_level_offer_title, languageName),
            why = stringResource(R.string.onboarding_level_offer_why),
        )
        Column(Modifier.semantics(mergeDescendants = true) {}, verticalArrangement = Arrangement.spacedBy(4.dp)) {
            minutes?.let { Readout(formatDuration(it * 60L, locale)) }
            Text(
                factsLine(
                    levelTestName(targetLanguage),
                    questions?.let { pluralStringResource(R.plurals.onboarding_level_offer_questions, it, it) },
                ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
        IntroActions(
            pending = pending,
            later = stringResource(R.string.onboarding_skip),
            now = stringResource(R.string.onboarding_level_offer_start),
            onLater = onSkip,
            onNow = onStart,
            note = if (failed) ({ BarError(stringResource(R.string.onboarding_save_failed)) }) else null,
        )
    }
}

@Composable
private fun IntroActions(
    pending: Boolean,
    later: String,
    now: String,
    onLater: () -> Unit,
    onNow: () -> Unit,
    note: (@Composable () -> Unit)? = null,
) {
    var pressed by rememberSaveable { mutableStateOf<IntroPress?>(null) }
    LaunchedEffect(pending) { if (!pending) pressed = null }
    PageActions(note = note) {
        TaskActions { main ->
            QuietAction(
                onClick = {
                    pressed = IntroPress.Later
                    onLater()
                },
                busy = pending && pressed == IntroPress.Later,
                enabled = !pending,
                focusableWhenDisabled = pending,
            ) { Text(later) }
            Button(
                onClick = {
                    pressed = IntroPress.Now
                    onNow()
                },
                modifier = main,
                busy = pending && pressed == IntroPress.Now,
                enabled = !pending,
                focusableWhenDisabled = pending,
            ) { Text(now) }
        }
    }
}
