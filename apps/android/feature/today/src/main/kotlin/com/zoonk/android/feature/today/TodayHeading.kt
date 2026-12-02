package com.zoonk.android.feature.today

import androidx.annotation.DrawableRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.InlineTextContent
import androidx.compose.foundation.text.appendInlineContent
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.Placeholder
import androidx.compose.ui.text.PlaceholderVerticalAlign
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withLink
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.zoonk.android.R
import com.zoonk.android.feature.mock.ChangeMockSchedule
import com.zoonk.android.feature.plan.shortDayRange
import com.zoonk.android.feature.session.FreshStart
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.PageTitleRow
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.dottedUnderline
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.format.spaceAfterSentence
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.api.models.ExamMoment
import com.zoonk.api.models.PlanStatus
import com.zoonk.api.models.StudySession
import com.zoonk.api.models.Today
import com.zoonk.api.models.TodayProgress
import kotlinx.datetime.toJavaLocalDate
import java.util.UUID

/** The page's title, under the buddy where [buddy] is given, wearing [expression]. */
@Composable
internal fun TodayPageHeader(
    title: String,
    modifier: Modifier = Modifier,
    buddy: BuddyLook? = null,
    expression: BuddyExpression? = null,
) {
    Column(modifier) {
        buddy?.let { TitleBuddy(it, expression ?: it.everydayExpression) }
        PageTitleRow(title)
    }
}

/**
 * Main's `TodayHeading`: the title says where the day stands (a day off under the sleeping buddy, a done day, a return
 * after days away), with the day's time beside it, and under it one line at most: only what changes today.
 */
@Composable
internal fun TodayHeading(
    model: TodayDayModel,
    buddy: BuddyLook,
    onAdjustPlan: () -> Unit,
    modifier: Modifier = Modifier,
    schedule: ((UUID) -> Unit)? = null,
) {
    val title =
        stringResource(
            when {
                model.allSkipped -> R.string.today_nothing_left
                model.dayOff -> R.string.today_day_off
                model.state == StudySession.State.DONE -> R.string.today_done_title
                model.welcomesBack -> R.string.today_welcome_back
                else -> R.string.today_title
            },
        )

    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (model.dayOff) TitleBuddy(buddy, BuddyExpression.Sleepy)
        PageTitleRow(title) {
            if (!model.allSkipped) DayTime(model, MaterialTheme.typography.headlineSmall, schedule = schedule)
        }
        if (!model.allSkipped) TodayLine(model, onAdjustPlan)
    }
}

/**
 * Main's `TitleBuddy`: the learner's buddy over a title, asleep on a day off and while a goal is paused, awake on a
 * return with no goal, cheering over a plan that's ready.
 */
@Composable
internal fun TitleBuddy(
    buddy: BuddyLook,
    expression: BuddyExpression = buddy.everydayExpression,
) {
    StandingBuddy(buddy, TITLE_BUDDY_HEIGHT, Modifier.padding(bottom = 4.dp), expression = expression)
}

private val TITLE_BUDDY_HEIGHT = 120.dp

/** One line at most, and only what changes today: a normal day has none. A return after days away leads with its title. */
@Composable
private fun TodayLine(
    model: TodayDayModel,
    onAdjustPlan: () -> Unit,
) {
    val today = model.today
    val exam = today.exam
    val daysLeft = today.goal.daysLeft?.toInt()
    val short = today.shortPlan

    when {
        model.welcomesBack -> {}

        short != null -> {
            Supporting(shortDayRange(short.days.toInt(), short.day.toInt()))
        }

        today.progress?.status is PlanStatus.PlanStatusNeedsAdjustingValue -> {
            NotEnoughTime(onAdjustPlan)
        }

        exam?.stage == ExamMoment.Stage.FINAL_STRETCH && daysLeft != null -> {
            Supporting(pluralStringResource(R.plurals.today_exam_in_days, daysLeft, exam.examName, daysLeft))
        }
    }
}

@Composable
private fun Supporting(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

@Composable
private fun NotEnoughTime(onAdjustPlan: () -> Unit) {
    val sentence = stringResource(R.string.today_fit_time_left)
    val link = stringResource(R.string.today_adjust_your_plan)
    val ink = MaterialTheme.colorScheme.onSurface
    val text =
        buildAnnotatedString {
            append(sentence)
            append(spaceAfterSentence(sentence))
            withLink(
                LinkAnnotation.Clickable(
                    tag = "adjust-plan",
                    styles = TextLinkStyles(SpanStyle(color = ink, fontWeight = FontWeight.Medium)),
                ) {
                    onAdjustPlan()
                },
            ) {
                append(link)
                appendInlineContent(CHEVRON)
            }
        }
    val chevron =
        mapOf(
            CHEVRON to
                InlineTextContent(Placeholder(1.em, 1.em, PlaceholderVerticalAlign.TextCenter)) {
                    com.zoonk.android.ui.components
                        .ListRowChevron()
                },
        )

    Text(text, inlineContent = chevron, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

private const val CHEVRON = "chevron"

/** The day welcomes the learner back until they start, except on a day they're ahead or resting. */
internal val TodayDayModel.welcomesBack: Boolean
    get() =
        day.freshStart == FreshStart.WelcomeBack &&
            day.showsFreshStart(today.studiedToday) &&
            state != StudySession.State.AHEAD &&
            state != StudySession.State.REST

internal val TodayProgress.status: PlanStatus?
    get() =
        when (this) {
            is TodayProgress.TodayProgressPreparationValue -> value.status
            is TodayProgress.TodayProgressLessonsValue -> value.status
            is TodayProgress.TodayProgressUnknownValue -> null
        }

/** The lessons left once the goal's date passed; null before it. */
internal fun Today.pastDateLessons(): Long? = (progress?.status as? PlanStatus.PlanStatusPastDateValue)?.value?.lessons

/** Minutes still ahead while the day is underway, the minutes actually studied once it's done. */
@Composable
internal fun DayTime(
    model: TodayDayModel,
    style: androidx.compose.ui.text.TextStyle,
    modifier: Modifier = Modifier,
    schedule: ((UUID) -> Unit)? = null,
) {
    val locale = currentLocale()
    val studied = model.day.studiedToday()
    val left = model.openMinutesLeft

    val text =
        when {
            model.state == StudySession.State.REST -> {
                null
            }

            model.state == StudySession.State.DONE -> {
                if (studied >
                    0
                ) {
                    stringResource(R.string.today_time_studied, formatMinutes(studied.toInt(), locale))
                } else {
                    null
                }
            }

            left == 0.0 -> {
                null
            }

            else -> {
                stringResource(R.string.today_time_left, formatMinutes(left, locale))
            }
        } ?: return

    val funding = model.today.mockFunding
    if (funding == null || model.state == StudySession.State.DONE || model.state == StudySession.State.REST) {
        Readout(text, modifier, style)
        return
    }

    // A day that keeps time for a mock exam is shorter than the learner's time a day, so its time opens why.
    val date = formatDate(funding.mockDate.toJavaLocalDate(), locale, DateStyle.Day, model.day.localDate.toJavaLocalDate())
    TodayPopover(
        title = stringResource(R.string.today_shorter_day),
        facts = null,
        note = stringResource(R.string.today_shorter_day_note, date),
        footer = { dismiss ->
            val id = funding.planItemId
            if (id != null && schedule != null) {
                ChangeMockSchedule {
                    dismiss()
                    schedule(id)
                }
            }
        },
        modifier = modifier,
    ) { open ->
        Readout(text, open.dottedUnderline(MaterialTheme.colorScheme.onSurfaceVariant), style)
    }
}

/** A status, so a day that changes while the learner is here (lessons that arrive) is announced. */
@Composable
internal fun TodayStatusLine(
    @DrawableRes icon: Int?,
    sentence: String,
    clause: String?,
    modifier: Modifier = Modifier,
    leading: (@Composable () -> Unit)? = null,
    link: AnnotatedString? = null,
) {
    Column(modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        HorizontalDivider()
        ListRow(
            modifier = Modifier.bleed(LIST_ITEM_INSET),
            leading =
                leading ?: icon?.let { symbol ->
                    {
                        Icon(
                            painterResource(symbol),
                            contentDescription = null,
                            modifier = Modifier.size(20.dp),
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
            headline = {
                val muted = MaterialTheme.colorScheme.onSurfaceVariant
                Text(
                    text =
                        buildAnnotatedString {
                            append(sentence)
                            if (clause != null) {
                                append(spaceAfterSentence(sentence))
                                withStyle(SpanStyle(color = muted, fontWeight = FontWeight.Normal)) { append(clause) }
                            }
                            if (link != null) {
                                append(spaceAfterSentence(clause ?: sentence))
                                append(link)
                            }
                        },
                )
            },
        )
        HorizontalDivider()
    }
}
