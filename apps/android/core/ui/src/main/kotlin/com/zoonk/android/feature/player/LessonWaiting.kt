package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.freeLessonReady

/**
 * Main's `LessonNotWrittenNotice`: a lesson its checks set aside, the shared limit notice with a
 * slow-down's Try again; other refusals show nothing here.
 */
@Composable
fun LessonNotWrittenNotice(
    writing: LessonWriting,
    onRetry: () -> Unit,
    onOpen: (AppRoute) -> Unit,
) {
    val limit =
        ((writing as? LessonWriting.Refused)?.refusal as? LessonRefusal.Limited)?.limit
    when {
        limit != null -> {
            val retry =
                when {
                    limit is Limit.SlowDown -> R.string.player_try_again
                    freeLessonReady(limit) -> R.string.player_start_the_lesson
                    else -> null
                }
            LimitNotice(
                limit = limit,
                subject = LimitSubject.Lessons,
                onCreateAccount = { onOpen(AppRoute.Login) },
                onSubscribe = { onOpen(AppRoute.Subscription) },
                action = retry?.let { { OutlinedButton(onClick = onRetry, size = ButtonSize.Small) { Text(stringResource(it)) } } },
            )
        }

        else -> {
            if (writing == LessonWriting.SetAside) {
                Notice(stringResource(R.string.player_set_aside_title), stringResource(R.string.player_set_aside_description))
            }
        }
    }
}

/** [LessonNotWrittenNotice] as a card under a stage's title: on Up next and on the lesson's own page. */
@Composable
fun LessonNotWrittenCard(
    writing: LessonWriting,
    onRetry: () -> Unit,
    onOpen: (AppRoute) -> Unit,
    modifier: Modifier = Modifier,
) {
    Surface(
        modifier.fillMaxWidth(),
        color = MaterialTheme.colorScheme.surfaceContainerHigh,
        shape = MaterialTheme.shapes.medium,
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            LessonNotWrittenNotice(writing, onRetry = onRetry, onOpen = onOpen)
        }
    }
}

@Composable
private fun Notice(
    title: String,
    description: String,
) {
    Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(title, style = MaterialTheme.typography.titleSmall)
        Text(description, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
}
