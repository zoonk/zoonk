package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.feature.onboarding.Refusal
import com.zoonk.android.feature.onboarding.WriteOutcome
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.materialCitationLabel
import com.zoonk.api.models.MaterialCitation
import com.zoonk.api.models.Source
import com.zoonk.api.models.SourceReadStatus
import kotlinx.coroutines.delay
import kotlin.time.Duration.Companion.seconds

/**
 * Material still being read is asked about again every few seconds while its chip is on screen and the app is in the
 * foreground, and at once when the learner comes back, until the reading ends; any other material keeps the status it
 * was added with.
 */
@Composable
internal fun shownReadStatus(
    sources: KeyedResources<String, Source>,
    item: AttachedSource,
): SourceReadStatus {
    if (item.readStatus != SourceReadStatus.READING) return item.readStatus
    val resource = remember(sources, item.id) { sources[item.id] }
    val state by resource.collectShown()
    val status = state.value?.readStatus ?: item.readStatus
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    if (status == SourceReadStatus.READING) {
        LaunchedEffect(resource, lifecycle) {
            var returned = false
            lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                if (returned) resource.refresh()
                returned = true
                while (true) {
                    delay(READ_CHECK)
                    resource.refresh()
                }
            }
        }
    }
    return status
}

internal val READ_CHECK = 3.seconds

/** What to do about material in the box that's gone or has nothing readable in it; nothing when all of it can be read. */
@Composable
internal fun UnreadableNote(chips: List<ShownChip>) {
    val missing = chips.filter { it.status == ChipStatus.Gone }
    val unread = chips.filter { it.status == ChipStatus.Unreadable }
    if (missing.isEmpty() && unread.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (missing.isNotEmpty()) {
            MaterialNote(
                missing.singleOrNull()?.let { stringResource(R.string.onboarding_material_unreadable_one, chipTitle(it.chip)) }
                    ?: stringResource(R.string.onboarding_material_unreadable_some),
            )
        }
        if (unread.isNotEmpty()) UnreadLine(unreadHint(unread.map { it.chip.title }))
    }
}

/** What to do about material with nothing readable in it ([titles], empty for pasted text), on Start and on Today's ask. */
@Composable
internal fun unreadHint(titles: List<String>) =
    titles.singleOrNull()?.let {
        stringResource(R.string.onboarding_material_unread_one, it.ifBlank { stringResource(R.string.onboarding_your_text) })
    } ?: stringResource(R.string.onboarding_material_unread_some)

@Composable
internal fun UnreadLine(hint: String) = MaterialNote(hint)

@Composable
private fun MaterialNote(text: String) {
    Text(
        text,
        modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
    )
}

data class MaterialTurn(
    val question: String,
    val outcome: WriteOutcome<com.zoonk.api.models.MaterialQuestionAnswer>,
)

@Composable
internal fun MaterialAnswer(
    outcome: WriteOutcome<com.zoonk.api.models.MaterialQuestionAnswer>,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val answer = (outcome as? WriteOutcome.Done)?.value
    if (answer == null) {
        val refusal = (outcome as? WriteOutcome.Refused)?.refusal
        if (refusal is Refusal.Limit) {
            LimitNotice(refusal.limit.reached, LimitSubject.Questions, onCreateAccount, onSubscribe)
            return
        }
        Text(
            stringResource(
                when (refusal) {
                    Refusal.SignUpRequired -> R.string.onboarding_question_sign_in
                    Refusal.SlowDown -> R.string.onboarding_question_slow_down
                    else -> R.string.onboarding_question_failed
                },
            ),
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
        return
    }

    OutlinedCard {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(answer.answer, style = MaterialTheme.typography.bodyLarge)
            if (answer.citations.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    answer.citations.forEach { citation ->
                        val label = materialCitationLabel(citation.title, citation.page, citation.unit == MaterialCitation.Unit.SLIDE)
                        Eyebrow(text = label, icon = R.drawable.ic_description)
                    }
                }
            }
        }
    }
}
