package com.zoonk.android.ui.components

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.subscription.CreateAccountButton
import com.zoonk.android.feature.subscription.ShownAllowance
import com.zoonk.android.feature.subscription.SubscribeButton
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import kotlinx.coroutines.delay
import java.time.Duration
import java.time.Instant

/**
 * What ran out as the title, and when it comes back as the one line under it. [opened]: the cap's day has
 * come, so nothing ran out any more: no title says it did and nothing is offered to buy.
 */
data class LimitWords(
    val title: String?,
    val line: String?,
    val opened: Boolean = false,
    /** What TalkBack hears in place of a [line] that counts down, so it isn't read again every second. */
    val said: String? = null,
    /** What's limited in a word or two ("Messages"), for the limit's row. */
    val label: String? = null,
)

/**
 * Main's `LimitNoticeBody`: a cap as its row, where the thing it limits is started. A cap with a day to come back
 * draws what's limited, the [allowance] as cells where the screen knows it, and that day; TalkBack hears the same as a
 * sentence. A short break, a missing account or a cap that came back has nothing to draw, so its words are the row's.
 * The way on ends it: "Create a free account" for a guest, "Subscribe" on Free, nothing when the limit only waits; an
 * [action] that tries again takes its place (a slow-down's Try again, a ready lesson's Start). [mark] draws what's
 * limited where a lock would say less (the paperclip for uploads).
 */
@Composable
fun LimitNotice(
    limit: Limit,
    subject: LimitSubject,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    modifier: Modifier = Modifier,
    action: (@Composable () -> Unit)? = null,
    actionSize: ButtonSize = ButtonSize.Small,
    allowance: ShownAllowance? = null,
    @DrawableRes mark: Int? = null,
) {
    val words = limitWords(limit, subject)
    val wayOn: (@Composable () -> Unit)? =
        when {
            action != null -> action
            limit.hasWayOn && !words.opened -> ({ LimitActions(limit, onCreateAccount, onSubscribe, actionSize) })
            else -> null
        }
    val back = (limit as? Limit.Reached)?.let { comesBackDay(it) }
    val label = words.label?.takeIf { back != null && !words.opened }
    val shownMark =
        when {
            limit is Limit.SlowDown -> R.drawable.ic_timer
            words.opened -> R.drawable.ic_lock_open
            else -> mark ?: R.drawable.ic_lock
        }

    LimitRow(
        modifier = modifier,
        mark = shownMark,
        label = label,
        words = words,
        allowance = allowance.takeIf { label != null },
        back = back.takeIf { label != null },
        wayOn = wayOn,
    )
}

/**
 * Main's `LimitRow`: the mark, what's limited (or, with nothing to draw, the [words] themselves), then the cells, the
 * day more comes back and the way on, which wrap under the words when the line is too short for them.
 */
@Composable
private fun LimitRow(
    @DrawableRes mark: Int,
    label: String?,
    words: LimitWords,
    allowance: ShownAllowance?,
    back: String?,
    wayOn: (@Composable () -> Unit)?,
    modifier: Modifier = Modifier,
) {
    val colors = MaterialTheme.colorScheme
    val said = sentence(words)

    FlowRow(
        modifier
            .fillMaxWidth()
            .heightIn(min = 44.dp)
            .padding(vertical = 6.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        itemVerticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(
            painterResource(mark),
            contentDescription = null,
            modifier = Modifier.size(MARK_SIZE * glyphScale()),
            tint = colors.onSurfaceVariant,
        )
        val text =
            if (label != null) {
                AnnotatedString(label)
            } else {
                buildAnnotatedString {
                    words.title?.let { withStyle(SpanStyle(fontWeight = FontWeight.Medium)) { append(it) } }
                    if (words.title != null && words.line != null) append("\n")
                    words.line?.let { line ->
                        withStyle(
                            SpanStyle(
                                color =
                                    if (words.title !=
                                        null
                                    ) {
                                        colors.onSurfaceVariant
                                    } else {
                                        Color.Unspecified
                                    },
                            ),
                        ) { append(line) }
                    }
                }
            }
        Text(
            text,
            Modifier.widthIn(min = LABEL_BASIS).weight(1f).semantics { contentDescription = said },
            fontWeight = if (label != null) FontWeight.Medium else null,
            style = MaterialTheme.typography.bodyMedium,
        )
        if (allowance != null || back != null || wayOn != null) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                allowance?.let { AllowanceCells(it.left, it.total) }
                back?.let {
                    Text(
                        it,
                        Modifier.clearAndSetSemantics {},
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                        maxLines = 1,
                    )
                }
                wayOn?.invoke()
            }
        }
    }
}

/** The whole fact as TalkBack hears it, the words a row draws in part. */
@Composable
private fun sentence(words: LimitWords): String {
    val line = words.said ?: words.line
    val title = words.title ?: return line.orEmpty()
    return gateSentence(title, line)
}

private val MARK_SIZE = 16.dp

/** Main's `basis-24`: what's limited keeps this much of the line before the rest wraps under it. */
private val LABEL_BASIS = 96.dp

/** The limit's way on, for a screen that draws its own words; [size] is [ButtonSize.Large] where it takes a large action's place, such as Run. */
@Composable
fun LimitActions(
    limit: Limit,
    onCreateAccount: () -> Unit,
    onSubscribe: () -> Unit,
    size: ButtonSize = ButtonSize.Small,
) {
    when {
        limit.needsAccount -> CreateAccountButton(onCreateAccount, size = size)
        limit.hasWayOn -> SubscribeButton(onSubscribe, size = size)
    }
}

val Limit.needsAccount: Boolean
    get() = this == Limit.SignUpRequired || (this is Limit.Reached && tier == LimitTier.Guest)

/** A guest can create an account and a free learner can subscribe; a subscriber or a slow-down only waits. */
val Limit.hasWayOn: Boolean
    get() = needsAccount || (this is Limit.Reached && subscribing)

private val Limit.Reached.subscribing: Boolean
    get() = tier == LimitTier.Free && liftedByPlus

/** Counted over the last 30 days, "a month" to the learner: each use comes back 30 days after it was made. */
private val Limit.Reached.rolling: Boolean
    get() = period == LimitPeriod.Rolling30Days

/** Used up for longer than a day: over the last 30 days, or for good. */
private val Limit.Reached.usedUp: Boolean
    get() = rolling || period == LimitPeriod.Total

/** The company that pays for the learner has no room, so they used nothing up: it's only paused until its day. */
val Limit.Reached.paused: Boolean
    get() = tier == LimitTier.Plus && rolling

private val Limit.Reached.freeLessons: Boolean
    get() = tier == LimitTier.Free && rolling

/**
 * When more comes back: the day of [Limit.Reached.availableAt] in the learner's calendar, "later today" or
 * "tomorrow" when it's that close, following the clock while it shows; a day's cap comes back tomorrow. Only a
 * free learner whose cap Plus raises is offered to subscribe. None for a guest, whose way on is an account, for a cap used up for good,
 * or when the API gave no day (never a guessed one).
 */
@Composable
fun comesBackLine(
    limit: Limit.Reached,
    mentionSubscription: Boolean = true,
): String? {
    val daily = limit.period == null || limit.period == LimitPeriod.Day
    val day = if (daily) OpeningDay.Tomorrow else rememberOpeningDay(limit.availableAt.takeIf { limit.rolling })
    val free = mentionSubscription && limit.subscribing
    return when {
        limit.tier == LimitTier.Guest || day == null -> {
            null
        }

        day == OpeningDay.Open -> {
            stringResource(R.string.limit_try_again_now)
        }

        day == OpeningDay.Today -> {
            stringResource(if (free) R.string.limit_more_later_today_or_subscribe else R.string.limit_more_later_today)
        }

        day == OpeningDay.Tomorrow -> {
            stringResource(if (free) R.string.limit_more_tomorrow_or_subscribe else R.string.limit_more_tomorrow)
        }

        else -> {
            val date = formatDate((day as OpeningDay.On).date, currentLocale(), DateStyle.DayMonth)
            stringResource(if (free) R.string.limit_more_on_or_subscribe else R.string.limit_more_on, date)
        }
    }
}

/**
 * Main's `useComesBackDay`: when a used-up cap comes back, in a few words for a limit's row ("Back tomorrow",
 * "Back on Dec 31"), nothing once it's back, for a guest, or for a cap that never comes back.
 */
@Composable
fun comesBackDay(limit: Limit.Reached): String? {
    val day = rememberOpeningDay(limit.availableAt.takeIf { limit.rolling })
    return when {
        limit.tier == LimitTier.Guest || limit.period == LimitPeriod.Total -> null
        !limit.rolling || day == OpeningDay.Tomorrow -> stringResource(R.string.limit_row_tomorrow)
        day == OpeningDay.Today -> stringResource(R.string.limit_row_later_today)
        day is OpeningDay.On -> stringResource(R.string.limit_row_back_on, formatDate(day.date, currentLocale(), DateStyle.DayNoYear))
        else -> null
    }
}

/** Words with the part a readout draws big, as main's `<strong>`. */
data class ReadoutWords(
    val text: String,
    val strong: String,
)

/** Main's `useComesBackReadout`: when more comes back, beside what's left on a limit's own screen ("more on Dec 31"). */
@Composable
fun comesBackReadout(limit: Limit.Reached?): ReadoutWords? {
    val day = rememberOpeningDay(limit?.availableAt?.takeIf { limit.rolling })
    val strong =
        when {
            limit == null || limit.tier == LimitTier.Guest -> return null
            !limit.rolling || day == OpeningDay.Tomorrow -> stringResource(R.string.limit_readout_tomorrow)
            day == OpeningDay.Today -> stringResource(R.string.limit_readout_later_today)
            day is OpeningDay.On -> formatDate(day.date, currentLocale(), DateStyle.DayNoYear)
            else -> return null
        }
    val text = stringResource(if (day is OpeningDay.On) R.string.limit_readout_on else R.string.limit_readout_when, strong)
    return ReadoutWords(text, strong)
}

/** A gate in one sentence, where there's room for only one (a toast, an error under a field): "{title}. {line}". */
@Composable
fun gateSentence(
    title: String,
    line: String?,
): String = line?.let { stringResource(R.string.limit_sentence, title, it) } ?: title

/**
 * The day a cap counted over the last 30 days gave has come while its gate shows: the gate's way to try is back,
 * so the next tap asks the server again, which decides. Never true for a day's cap or one with no day.
 */
@Composable
fun limitLifted(limit: Limit?): Boolean =
    limit is Limit.Reached && limit.rolling && rememberOpeningDay(limit.availableAt) == OpeningDay.Open

@Composable
fun liveLimit(limit: Limit?): Limit? {
    val over = if (limit is Limit.SlowDown) rememberSecondsLeft(limit.until) <= 0 else limitLifted(limit)
    return limit.takeUnless { over }
}

/** Whether new lessons have opened since the refusal: the server then gets asked again (main's `useFreeLessonReady`). */
@Composable
fun lessonReady(limit: Limit): Boolean = limit is Limit.Reached && limitLifted(limit)

/** Main's `useLessonLimitWords`: the free learner's month or their company's with the day more comes back, a guest's, or the day's. */
@Composable
private fun lessonWords(limit: Limit.Reached): LimitWords =
    when {
        limitLifted(limit) -> {
            LimitWords(
                stringResource(if (limit.paused) R.string.limit_lessons_back else R.string.limit_lesson_ready),
                line = null,
                opened = true,
            )
        }

        limit.freeLessons -> {
            LimitWords(
                stringResource(R.string.limit_lessons_free),
                comesBackLine(limit),
                label = stringResource(R.string.limit_free_lessons),
            )
        }

        limit.tier == LimitTier.Guest -> {
            LimitWords(stringResource(R.string.limit_lessons_guest), line = null)
        }

        else -> {
            LimitWords(
                stringResource(if (limit.paused) R.string.limit_lessons_paused else R.string.limit_lessons_day),
                comesBackLine(limit),
                label = stringResource(R.string.limit_label_new_lessons),
            )
        }
    }

@Composable
fun limitWords(
    limit: Limit,
    subject: LimitSubject,
): LimitWords =
    when (limit) {
        is Limit.SlowDown -> {
            slowDownWords(limit)
        }

        Limit.SignUpRequired -> {
            LimitWords(title = stringResource(R.string.limit_sign_up_required), line = null)
        }

        is Limit.Reached -> {
            when (subject) {
                LimitSubject.Lessons -> {
                    lessonWords(limit)
                }

                LimitSubject.MapLessons -> {
                    mapLessonsWords(limit)
                }

                else -> {
                    val line = comesBackLine(limit, mentionSubscription = subject != LimitSubject.Outlines)
                    if (limitLifted(limit)) {
                        LimitWords(title = null, line = line, opened = true)
                    } else {
                        LimitWords(
                            reachedTitle(limit, subject)?.let { stringResource(it) },
                            line,
                            label = rowLabel(subject).takeIf { limit.tier != LimitTier.Guest }?.let { stringResource(it) },
                        )
                    }
                }
            }
        }
    }

/**
 * Main's `useSlowDownWords`: the line names the wait and counts it down, in seconds under a minute and in
 * minutes above, until it says the learner can try again. TalkBack hears the wait it was first given once
 * ([LimitWords.said]), and again only when the wait is over.
 */
@Composable
private fun slowDownWords(limit: Limit.SlowDown): LimitWords {
    val seconds = rememberSecondsLeft(limit.until)
    val line = waitLine(seconds)
    val first = remember(limit.until) { line }
    return LimitWords(title = null, line = line, said = if (seconds > 0) first else line)
}

/**
 * Whole seconds left before a short break's [end]. The clock is read once, as it first shows; then it counts
 * by the same monotonic delays as the wait that lifts the refusal, so a clock changed meanwhile moves neither.
 */
@Composable
fun rememberSecondsLeft(end: Instant): Long {
    val clock = LocalClock.current
    val left = remember(end) { mutableLongStateOf(wholeSecondsLeft(Duration.between(clock.instant(), end).toMillis())) }
    LaunchedEffect(end) {
        var millis = Duration.between(clock.instant(), end).toMillis()
        while (millis > 0) {
            val step = (millis % MILLIS_PER_SECOND).takeIf { it > 0 } ?: MILLIS_PER_SECOND
            delay(step)
            millis -= step
            left.longValue = wholeSecondsLeft(millis)
        }
    }
    return left.longValue
}

private fun wholeSecondsLeft(millis: Long): Long = ((millis + MILLIS_PER_SECOND - 1) / MILLIS_PER_SECOND).coerceAtLeast(0)

@Composable
private fun waitLine(seconds: Long): String =
    when {
        seconds <= 0 -> {
            stringResource(R.string.limit_try_again_now)
        }

        seconds < SECONDS_PER_MINUTE -> {
            pluralStringResource(R.plurals.limit_slow_down_seconds, seconds.toInt(), formatNumber(seconds.toDouble(), currentLocale()))
        }

        else -> {
            val minutes = (seconds + SECONDS_PER_MINUTE - 1) / SECONDS_PER_MINUTE
            pluralStringResource(
                R.plurals.limit_slow_down_minutes,
                minutes.coerceAtMost(Int.MAX_VALUE.toLong()).toInt(),
                formatNumber(minutes.toDouble(), currentLocale()),
            )
        }
    }

private const val MILLIS_PER_SECOND = 1000L
private const val SECONDS_PER_MINUTE = 60L

/**
 * Main's `useMapLessonsWords`: a map writes its lessons first, so a free learner's map waits until all of
 * them fit in the lessons left over the last 30 days, and one that needs more than that never fits. The
 * learner may still have lessons left, so these words never say they used them.
 */
@Composable
private fun mapLessonsWords(limit: Limit.Reached): LimitWords {
    val opens = rememberOpeningDay(limit.availableAt.takeIf { limit.freeLessons })
    return when {
        !limit.freeLessons -> {
            LimitWords(
                stringResource(R.string.limit_map_needs_subscription),
                stringResource(R.string.limit_map_needs_subscription_line),
            )
        }

        opens == OpeningDay.Open -> {
            LimitWords(stringResource(R.string.limit_map_ready), line = null, opened = true)
        }

        else -> {
            LimitWords(stringResource(R.string.limit_map_not_enough), mapOpensLine(opens))
        }
    }
}

@Composable
private fun mapOpensLine(day: OpeningDay?): String? =
    when (day) {
        null, OpeningDay.Open -> null
        OpeningDay.Today -> stringResource(R.string.limit_map_enough_today)
        OpeningDay.Tomorrow -> stringResource(R.string.limit_map_enough_tomorrow)
        is OpeningDay.On -> stringResource(R.string.limit_map_enough_on, formatDate(day.date, currentLocale(), DateStyle.DayMonth))
    }

/** The lesson screen's line: what stays free, then when the next lesson comes, as the web joins them. */
@Composable
fun stillReviewLine(limit: Limit.Reached): String =
    listOfNotNull(stringResource(R.string.limit_still_review), lessonWords(limit).line).joinToString(" ")

/** Main's `useLimitLabels`: what each cap limits, in a word or two, for its row; a map's lessons have none. */
@StringRes
private fun rowLabel(subject: LimitSubject): Int? =
    when (subject) {
        LimitSubject.Help -> R.string.limit_label_limit
        LimitSubject.Messages -> R.string.limit_label_messages
        LimitSubject.Explanations -> R.string.limit_label_explanations
        LimitSubject.Lessons -> R.string.limit_label_new_lessons
        LimitSubject.MapLessons -> null
        LimitSubject.MindMaps -> R.string.limit_label_maps
        LimitSubject.Outlines -> null
        LimitSubject.Calls -> R.string.limit_label_call_time
        LimitSubject.Uploads -> R.string.limit_label_uploads
        LimitSubject.Questions -> R.string.limit_label_questions
        LimitSubject.Runs -> R.string.limit_label_runs
    }

/** Lessons read [lessonWords], a map's lessons [mapLessonsWords]. */
@StringRes
private fun reachedTitle(
    limit: Limit.Reached,
    subject: LimitSubject,
): Int? {
    if (limit.paused) return R.string.limit_paused
    val used = limit.usedUp
    val guest = limit.tier == LimitTier.Guest

    return when (subject) {
        LimitSubject.Help -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_help_used
            } else {
                R.string.limit_help_day
            }
        }

        LimitSubject.Messages -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_messages_used
            } else {
                R.string.limit_messages_day
            }
        }

        LimitSubject.Explanations -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_explanations_used
            } else {
                R.string.limit_explanations_day
            }
        }

        LimitSubject.MindMaps -> {
            if (guest) {
                R.string.limit_mind_maps_guest
            } else if (used) {
                R.string.limit_mind_maps_used
            } else {
                R.string.limit_mind_maps_day
            }
        }

        LimitSubject.Outlines -> {
            if (guest) {
                R.string.limit_outlines_guest
            } else if (used) {
                R.string.limit_outlines_used
            } else {
                R.string.limit_outlines_day
            }
        }

        LimitSubject.Uploads -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_uploads_used
            } else {
                R.string.limit_uploads_day
            }
        }

        LimitSubject.Questions -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_questions_used
            } else {
                R.string.limit_questions_day
            }
        }

        LimitSubject.Runs -> {
            if (guest) {
                R.string.limit_help_guest
            } else if (used) {
                R.string.limit_runs_used
            } else {
                R.string.limit_runs_day
            }
        }

        LimitSubject.Calls -> {
            when (limit.period) {
                LimitPeriod.Rolling30Days -> R.string.limit_call_time_used
                LimitPeriod.Total -> R.string.conversation_calls_need_account
                else -> R.string.conversation_no_calls_today
            }
        }

        LimitSubject.Lessons, LimitSubject.MapLessons -> {
            null
        }
    }
}
