package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.KeyedResources
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.onboarding.AttachedSource
import com.zoonk.android.ui.components.InlineFailure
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
fun shownReadStatus(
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

val READ_CHECK = 3.seconds

/** What to do about material in the box that's gone or has nothing readable in it; nothing when all of it can be read. */
@Composable
fun UnreadableNote(chips: List<ShownChip>) {
    val missing = chips.filter { it.status == ChipStatus.Gone }
    val unread = chips.filter { it.status == ChipStatus.Unreadable }
    if (missing.isEmpty() && unread.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (missing.isNotEmpty()) {
            InlineFailure(
                missing.singleOrNull()?.let { stringResource(R.string.onboarding_material_unreadable_one, chipTitle(it.chip)) }
                    ?: stringResource(R.string.onboarding_material_unreadable_some),
            )
        }
        if (unread.isNotEmpty()) InlineFailure(unreadHint(unread.map { it.chip.title }))
    }
}

/** What to do about material with nothing readable in it ([titles], empty for pasted text), on Start and on Today's ask. */
@Composable
fun unreadHint(titles: List<String>) =
    titles.singleOrNull()?.let {
        stringResource(R.string.onboarding_material_unread_one, it.ifBlank { stringResource(R.string.onboarding_your_text) })
    } ?: stringResource(R.string.onboarding_material_unread_some)
