package com.zoonk.android.feature.player

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.GenerationKind
import com.zoonk.android.data.GenerationRun
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.GenerationWait
import com.zoonk.android.ui.components.LayoutPart
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitNotice
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.freeLessonReady
import com.zoonk.android.ui.components.layoutPart

/** Main's `useWaitWords`: a challenge's wait names a challenge, since the learner tapped one on the Plan or Today. */
data class LessonWaitWords(
    @StringRes val notReady: Int,
    @StringRes val gettingReady: Int,
    @StringRes val ready: Int,
    @StringRes val stopped: Int,
    @StringRes val start: Int,
)

fun lessonWaitWords(kind: GenerationKind): LessonWaitWords =
    if (kind == GenerationKind.Challenge) {
        LessonWaitWords(
            notReady = R.string.player_challenge_not_written_title,
            gettingReady = R.string.player_getting_challenge_ready,
            ready = R.string.player_challenge_ready,
            stopped = R.string.player_challenge_wait_stopped,
            start = R.string.player_start_this_challenge,
        )
    } else {
        LessonWaitWords(
            notReady = R.string.player_not_written_title,
            gettingReady = R.string.player_getting_lesson_ready,
            ready = R.string.player_lesson_ready,
            stopped = R.string.player_wait_stopped,
            start = R.string.player_start_this_lesson,
        )
    }

/** A lesson's run while it's written, and what that takes, on the lesson page and the session's next stop; [note] sits over its bar, as main's does. */
@Composable
fun LessonWritingProgress(
    kind: GenerationKind,
    run: GenerationRun,
    onRetry: (() -> Unit)?,
    note: String?,
    progressShare: Float? = null,
) {
    val shown = note?.takeUnless { run.status == GenerationRun.Status.Failed }
    GenerationWait(
        kind,
        run,
        onRetry,
        share = progressShare,
        header =
            if (shown == null) {
                null
            } else {
                {
                    Text(
                        shown,
                        modifier =
                            Modifier.layoutPart(LayoutPart.GENERATION_WAIT, LayoutPart.Part.Note).semantics {
                                liveRegion = LiveRegionMode.Polite
                            },
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            },
    )
}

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
