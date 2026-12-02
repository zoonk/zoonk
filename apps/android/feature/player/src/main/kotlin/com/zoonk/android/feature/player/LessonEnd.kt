package com.zoonk.android.feature.player

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.TrackShown
import com.zoonk.android.feature.ceremonies.momentBuddy
import com.zoonk.android.feature.certificates.CertificateName
import com.zoonk.android.feature.certificates.naming
import com.zoonk.android.feature.player.engine.CompletionStatus
import com.zoonk.android.feature.player.engine.LessonAction
import com.zoonk.android.feature.player.engine.LessonPlayerState
import com.zoonk.android.feature.player.engine.LessonRefusal
import com.zoonk.android.feature.player.engine.lessonMap
import com.zoonk.android.feature.player.engine.screen
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.LessonMapView
import com.zoonk.android.feature.player.steps.LessonMessage
import com.zoonk.android.feature.player.steps.count
import com.zoonk.android.feature.practice.SaveErrorText
import com.zoonk.android.feature.session.CatchUpLine
import com.zoonk.android.feature.session.DayMoment
import com.zoonk.android.feature.session.SessionDayProgress
import com.zoonk.android.feature.session.ownBrainPower
import com.zoonk.android.feature.subscription.LessonAllowance
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.TitleBuddy
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.Limit
import com.zoonk.android.ui.components.LimitPeriod
import com.zoonk.android.ui.components.LimitSubject
import com.zoonk.android.ui.components.LimitTier
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.MomentReadouts
import com.zoonk.android.ui.components.MomentScore
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.SectionLabel
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TaskSegment
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.freeLessonReady
import com.zoonk.android.ui.components.limitWords
import com.zoonk.android.ui.components.rememberSecondsLeft
import com.zoonk.android.ui.components.stillReviewLine
import com.zoonk.android.ui.components.taskColumn
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.scaffold.ResultPages
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.LearnerSummaryBuddy
import com.zoonk.api.models.LessonFit
import com.zoonk.api.models.LibraryLessonCompletion
import com.zoonk.api.models.Milestone
import java.time.Instant
import kotlin.math.roundToLong

@Composable
private fun AccessLayout(
    icon: Int,
    title: String,
    description: String?,
) {
    LessonColumnBeforeFold { LessonMessage(icon, title, description) }
}

/** A refused run never dead-ends: each refusal says why here, and [lessonAccessBar] holds its way on (main's `LessonAccessScreen`). */
@Composable
fun LessonAccessScreen(
    refusal: LessonRefusal,
    onRetry: () -> Unit,
    buddy: LearnerSummaryBuddy? = null,
    freeLessons: FreeLessons? = null,
) {
    when (refusal) {
        is LessonRefusal.Limited -> {
            val limit = refusal.limit
            if (limit is Limit.SlowDown) {
                SlowDown(limit.until, onRetry)
            } else {
                refusal.reached()?.let { Limited(it, buddy, freeLessons) }
            }
        }

        LessonRefusal.NotFound -> {
            AccessLayout(
                R.drawable.ic_error,
                stringResource(R.string.player_not_found_title),
                stringResource(R.string.player_not_found_description),
            )
        }

        LessonRefusal.Failed -> {
            AccessLayout(
                R.drawable.ic_error,
                stringResource(R.string.player_start_failed_title),
                stringResource(R.string.player_start_failed_description),
            )
        }
    }
}

/** The bottom bar's actions from [LessonAccessScreen]; none while a slow-down counts down to opening the lesson. */
fun lessonAccessBar(
    refusal: LessonRefusal,
    onRetry: () -> Unit,
    exits: LessonPlayerExits,
): (@Composable () -> Unit)? {
    val (label, onClick) =
        when (refusal) {
            // ✕ already leaves, so a lesson that isn't there offers the way on.
            LessonRefusal.NotFound -> {
                R.string.not_found_go_home to { exits.replace(AppRoute.Today) }
            }

            LessonRefusal.Failed -> {
                R.string.player_try_again to onRetry
            }

            is LessonRefusal.Limited -> {
                val reached = refusal.reached() ?: return null
                when (reached.tier) {
                    LimitTier.Guest -> return { GuestLessonsBar { exits.open(AppRoute.Login) } }
                    LimitTier.Free -> return { FreeLessonsBar(reached, onRetry, exits) }
                    LimitTier.Plus -> R.string.player_back to exits::close
                }
            }
        }
    return { TaskActionBar { TaskActions { main -> Button(onClick = onClick, modifier = main) { Text(stringResource(label)) } } } }
}

@Composable
private fun GuestLessonsBar(onAccount: () -> Unit) {
    TaskActionBar {
        TaskActions { main ->
            Column(
                main.width(IntrinsicSize.Max),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Button(onClick = onAccount, modifier = Modifier.fillMaxWidth()) {
                    Text(stringResource(R.string.limit_create_account))
                }
                TextButton(onClick = onAccount, size = ButtonSize.Small) {
                    Text(stringResource(R.string.gate_log_in))
                }
            }
        }
    }
}

/**
 * The mistakes, which need no new lesson, beside "Subscribe", and once the next free lesson has opened, "Start" in its
 * place, which asks the server again; it never starts by itself. Nothing ran out then, so nothing is offered to buy.
 */
@Composable
private fun FreeLessonsBar(
    reached: Limit.Reached,
    onRetry: () -> Unit,
    exits: LessonPlayerExits,
) {
    TaskActionBar {
        TaskActions { main ->
            OutlinedButton(onClick = { exits.open(AppRoute.Mistakes) }) { Text(stringResource(R.string.mistakes_practice)) }
            if (freeLessonReady(reached)) {
                Button(onClick = onRetry, modifier = main) { Text(stringResource(R.string.player_start_the_lesson)) }
            } else {
                Button(onClick = { exits.open(AppRoute.Subscription) }, modifier = main) {
                    Text(stringResource(R.string.subscription_subscribe))
                }
            }
        }
    }
}

private fun LessonRefusal.reached(): Limit.Reached? =
    when (this) {
        is LessonRefusal.Limited -> {
            when (val limit = limit) {
                is Limit.SlowDown -> null
                Limit.SignUpRequired -> Limit.Reached(LimitTier.Guest, LimitPeriod.Total)
                is Limit.Reached -> limit
            }
        }

        else -> {
            null
        }
    }

@Composable
private fun Limited(
    reached: Limit.Reached,
    buddy: LearnerSummaryBuddy?,
    freeLessons: FreeLessons?,
) {
    val title = limitWords(reached, LimitSubject.Lessons).title.orEmpty()

    when (reached.tier) {
        LimitTier.Guest -> {
            AccessLayout(R.drawable.ic_person_add, title, stringResource(R.string.player_guest_limit_description))
        }

        LimitTier.Free -> {
            TrackShown(AnalyticsEvent.SubscriptionGateShown)
            FreeLessonsGate(reached, title, buddy, freeLessons)
        }

        LimitTier.Plus -> {
            AccessLayout(R.drawable.ic_hourglass_empty, title, stillReviewLine(reached))
        }
    }
}

/** How many lessons a free learner starts in 30 days, read only once the gate shows them. */
typealias FreeLessons = @Composable () -> Int?

/**
 * Main's free lessons' gate: the buddy asleep over what ran out, awake once the next lesson is back, then none of the [freeLessons] left as cells with the
 * day more come back, which go once the next lesson is back.
 */
@Composable
private fun FreeLessonsGate(
    reached: Limit.Reached,
    title: String,
    buddy: LearnerSummaryBuddy?,
    freeLessons: FreeLessons?,
) {
    LessonColumnBeforeFold {
        Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) {
                val look = buddy.momentBuddy().look
                TitleBuddy(look, if (freeLessonReady(reached)) look.everydayExpression else BuddyExpression.Sleepy)
                Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
            }
            if (reached.period == LimitPeriod.Rolling30Days && !freeLessonReady(reached)) {
                freeLessons?.invoke()?.let { LessonAllowance(ShownAllowance(left = 0, total = it, limit = reached)) }
            }
        }
    }
}

/** Counts down to [until], then opens the lesson by itself; a refusal after that counts its own wait. */
@Composable
private fun SlowDown(
    until: Instant,
    onRetry: () -> Unit,
) {
    val shown = rememberSecondsLeft(until)
    val over = shown <= 0

    LaunchedEffect(until, over) {
        if (over) onRetry()
    }

    AccessLayout(
        R.drawable.ic_hourglass_empty,
        stringResource(R.string.player_slow_down_title),
        pluralStringResource(R.plurals.player_slow_down_description, shown.toInt(), count(shown.toInt())),
    )
}

@Composable
fun LessonCompletionView(
    state: LessonPlayerState,
    onReportSaveFailure: () -> Unit = {},
) {
    val completion = state.completion ?: return
    val title =
        when (completion.status) {
            CompletionStatus.Ready -> R.string.player_nothing_left_title
            CompletionStatus.Failed -> R.string.player_lesson_not_saved
            else -> R.string.player_saving_progress
        }

    ResultPages(
        withMoment = false,
        columnModifier = Modifier.taskColumn(),
        done = {
            Column(Modifier.semantics { liveRegion = LiveRegionMode.Polite }, verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Text(
                    stringResource(title),
                    Modifier.semantics { heading() },
                    color =
                        if (completion.status ==
                            CompletionStatus.Saving
                        ) {
                            MaterialTheme.colorScheme.onSurfaceVariant
                        } else {
                            Color.Unspecified
                        },
                    style = MaterialTheme.typography.headlineSmall,
                )
                when (completion.status) {
                    CompletionStatus.Ready -> {
                        Text(
                            stringResource(R.string.player_nothing_left_description),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodyLarge,
                        )
                    }

                    CompletionStatus.Failed -> {
                        SaveErrorText(
                            failures = completion.saveFailures,
                            firstFailureMessage = stringResource(R.string.player_save_failed),
                            textStyle = MaterialTheme.typography.bodyLarge,
                            onReport = onReportSaveFailure,
                        )
                    }

                    else -> {}
                }
            }
        },
        next = {},
    )
}

@Composable
internal fun LessonReadouts(
    state: LessonPlayerState,
    withFacts: Boolean = true,
) {
    val result = state.completion?.result ?: return
    val segments = state.screen().segments
    val correct = segments.count { it == TaskSegment.Right }
    val answered = correct + segments.count { it == TaskSegment.Wrong }
    val block = result.studyBlock
    val brainPower = block?.ownBrainPower ?: result.brainPower
    val locale = currentLocale()

    val studied =
        result.seconds.takeIf { withFacts && it > 0 }?.let { seconds ->
            stringResource(R.string.player_time_studied, formatDuration(seconds, locale))
        }

    MomentReadouts(brainPower, score = MomentScore(answered, correct), facts = listOfNotNull(studied))
}

/** What the lesson's end does on its main button and on Enter before it's saved: finish, or try again. Null while it saves. */
internal fun completionMainAction(
    state: LessonPlayerState,
    viewModel: LessonPlayerViewModel,
): (() -> Unit)? =
    when (state.completion?.status) {
        CompletionStatus.Ready, CompletionStatus.Failed -> {
            { viewModel.dispatch(LessonAction.CompletionRetried) }
        }

        else -> {
            null
        }
    }

@Composable
fun CompletionActions(
    state: LessonPlayerState,
    viewModel: LessonPlayerViewModel,
) {
    val status = state.completion?.status ?: return
    val main = completionMainAction(state, viewModel)
    val label =
        when (status) {
            CompletionStatus.Ready -> R.string.player_finish
            CompletionStatus.Failed -> R.string.player_try_again
            else -> R.string.player_action_continue
        }

    TaskActions { width ->
        Button(onClick = { main?.invoke() }, busy = status == CompletionStatus.Saving, enabled = main != null, modifier = width) {
            Text(stringResource(label))
        }
    }
}

/** Where a guest's lesson sits: its course and its place in its chapter (main's `GuestLessonFit`). */
@Composable
internal fun WhereItFits(fit: LessonFit) {
    val chapter = fit.chapter
    val lessons = chapter.lessonCount.toInt().coerceAtLeast(1)
    val locale = currentLocale()

    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(
                stringResource(R.string.player_part_of),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            fit.course?.let { course ->
                val hours = (course.minutes / MINUTES_PER_HOUR.toDouble()).roundToLong().coerceAtLeast(1)
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(course.title, style = MaterialTheme.typography.titleMedium)
                    Text(
                        pluralStringResource(
                            R.plurals.player_course_size,
                            course.chapterCount.toInt(),
                            count(course.chapterCount.toInt()),
                            formatDuration(hours * MINUTES_PER_HOUR * SECONDS_PER_MINUTE, locale),
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    chapter.title,
                    modifier = Modifier.weight(1f),
                    style = MaterialTheme.typography.labelLarge,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    pluralStringResource(
                        R.plurals.player_lesson_of,
                        chapter.lessonCount.toInt(),
                        count(chapter.lessonNumber.toInt()),
                        count(chapter.lessonCount.toInt()),
                    ),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
            MeterParts(
                List(lessons) { index ->
                    MeterPart(
                        if (index <
                            chapter.lessonNumber
                        ) {
                            MeterPart.Fill.Solid(MaterialTheme.colorScheme.tertiary)
                        } else {
                            MeterPart.Fill.Track
                        },
                    )
                },
            )
        }
    }
}

private const val MINUTES_PER_HOUR = 60L
private const val SECONDS_PER_MINUTE = 60L
