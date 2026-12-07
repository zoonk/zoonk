package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.Choice
import com.zoonk.android.feature.onboarding.ChoiceList
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.format.factsLine

/** What a language plan gives the most time to: speaking with people, or every skill evenly. */
const val CONVERSATION = "conversation"
const val BALANCED = "balanced"

val LANGUAGE_FOCUSES = listOf(CONVERSATION, BALANCED)

/** Main's `useLanguageFocusWords().name`. */
@Composable
fun languageFocusName(focus: String): String =
    stringResource(if (focus == CONVERSATION) R.string.plan_focus_conversation else R.string.plan_focus_balanced)

/**
 * Main's `conversationLine`: what leaning toward conversation brings this learner. Calls come with a subscription, so
 * a learner without one hears only what they get and that the calls need one.
 */
fun languageFocusLineResource(callsRequirePlus: Boolean): Int =
    if (callsRequirePlus) R.string.plan_focus_conversation_line_free else R.string.plan_focus_conversation_line

/**
 * Main's `LanguageFocusChoices`: the two choices, each with what it comes to under it ([dates], such as when the plan
 * would end with it). [onPick] hears every tap, the current choice's too.
 */
@Composable
fun LanguageFocusChoices(
    value: String?,
    callsRequirePlus: Boolean,
    onPick: (String) -> Unit,
    modifier: Modifier = Modifier,
    pending: Boolean = false,
    busyValue: String? = null,
    dates: Map<String, String> = emptyMap(),
) {
    val line = stringResource(languageFocusLineResource(callsRequirePlus))
    ChoiceList(
        choices =
            LANGUAGE_FOCUSES.map { focus ->
                Choice(
                    focus,
                    languageFocusName(focus),
                    if (focus == CONVERSATION) listOfNotNull(line, dates[focus]).factsLine() else dates[focus],
                )
            },
        value = value,
        label = stringResource(R.string.plan_focus_title),
        readOnly = pending,
        busyValue = busyValue.takeIf { pending },
        onChange = onPick,
        modifier = modifier,
    )
}

/** Main's `LanguageFocusPicker`'s sheet: a row's own edit, where a pick saves at once and picking the same one only closes. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LanguageFocusSheet(
    value: String,
    callsRequirePlus: Boolean,
    onDismiss: () -> Unit,
    onPick: (String) -> Unit,
    pending: Boolean = false,
    failed: Boolean = false,
) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            Modifier.verticalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(
                stringResource(R.string.plan_focus_title),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleLarge,
            )
            LanguageFocusChoices(
                value = picked.takeIf { pending } ?: value,
                callsRequirePlus = callsRequirePlus,
                onPick = {
                    if (it == value) {
                        onDismiss()
                    } else {
                        picked = it
                        onPick(it)
                    }
                },
                pending = pending,
                busyValue = picked,
            )
            if (failed) Text(stringResource(R.string.onboarding_save_failed), color = MaterialTheme.colorScheme.error)
        }
    }
}
