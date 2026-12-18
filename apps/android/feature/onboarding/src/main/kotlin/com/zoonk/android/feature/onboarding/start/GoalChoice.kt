package com.zoonk.android.feature.onboarding.start

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.feature.onboarding.GoalError
import com.zoonk.android.feature.onboarding.GoalLimitReason
import com.zoonk.android.feature.wait.ReadyMark
import com.zoonk.android.feature.wait.SampleLessons
import com.zoonk.android.feature.wait.WaitPanel
import com.zoonk.android.feature.wait.lessonOneFacts
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LearnKind
import com.zoonk.android.ui.components.LineStop
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.StopsLine
import com.zoonk.android.ui.components.busyClickable
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDuration
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OnboardingGuide
import com.zoonk.api.models.PathGoal
import com.zoonk.api.models.PathOnboardingDraft
import com.zoonk.api.models.PathOnboardingDraftOpening
import com.zoonk.api.models.PathUnderstoodGoal
import com.zoonk.api.models.SourceReadStatus
import com.zoonk.api.models.ReadyLesson as SampleLesson

/** Main's `offersChoice`: one goal read, with room to follow it; anything else keeps the card. */
internal fun PathOnboardingDraft.offersChoice(goals: List<PathUnderstoodGoal>): Boolean =
    status == PathOnboardingDraft.Status.UNDERSTOOD && goals.size == 1 && activeGoalsLeft != 0L

/** A goal whose material couldn't be read opens on its card, where that's said. */
internal fun PathOnboardingDraft.materialUnread(): Boolean = materialMissing || sources.any { it.readStatus == SourceReadStatus.UNREADABLE }

private val PLAN_STOPS =
    listOf(LineStop(LearnKind.Lesson), LineStop(LearnKind.Lesson), LineStop(LearnKind.Practice), LineStop(LearnKind.Lesson))

/**
 * Main's `GoalChoice`: the goal's name and what to do with it now. Lesson 1 written: play it, or tailor the plan first.
 * Not written: its time to write and the lessons to try meanwhile. Nothing is made of the goal until a press, and while
 * it's made only the pressed control is busy.
 */
@Composable
internal fun ColumnScope.GoalChoice(
    goal: PathUnderstoodGoal,
    draft: PathOnboardingDraft,
    lessons: List<SampleLesson>,
    creating: GoalOpens?,
    error: GoalError?,
    plusLimit: GoalLimitReason?,
    onStart: (GoalOpens) -> Unit,
    onCreateAccount: () -> Unit,
    onOpenPlan: () -> Unit,
    onSubscribe: () -> Unit,
) {
    val waits = creating != null || plusLimit != null || error?.needsAccount == true
    val opening = draft.opening
    val start = { next: GoalOpens -> if (!waits) onStart(next) }
    OnboardingHeading(goal.draft.displayName ?: goal.draft.title)
    if (opening != null) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            LessonCard(opening, busy = creating == GoalOpens.Play) { start(GoalOpens.Play) }
            draft.guide?.let(::Tailor)?.takeIf { it.questions > 0 || it.testMinutes != null }?.let { tailor ->
                TailorCard(tailor, busy = creating == GoalOpens.Tailor) { start(GoalOpens.Tailor) }
            }
        }
    } else {
        UnwrittenLesson(
            isExam = goal.draft.kind.value == PathGoal.Kind.EXAM.value,
            minutes =
                draft.guide
                    ?.lesson
                    ?.preparationMinutes
                    ?.toInt(),
        )
        val shown = lessons.filterNot { lesson -> goal.draft.targetLanguage?.let { it == lesson.course.targetLanguage } == true }
        if (shown.isEmpty()) {
            PlanLine()
        } else {
            SampleLessons(
                shown,
                onPlay = { start(GoalOpens.Sample(it.lesson.id.toString())) },
                playing = (creating as? GoalOpens.Sample)?.lessonId,
                enabled = !waits,
            )
        }
    }
    val main = if (opening != null) GoalOpens.Play else GoalOpens.Setup
    if (plusLimit != null) {
        GoalLimitWall(plusLimit, onSubscribe, onOpenPlan)
    } else {
        GoalFooter(error, onCreateAccount, onOpenPlan, onSubscribe) {
            Button(busy = creating == main, onClick = { start(main) }, modifier = Modifier.fillMaxWidth()) {
                Text(stringResource(if (opening != null) R.string.onboarding_play else R.string.onboarding_get_lesson_one))
            }
        }
    }
}

@Composable
private fun ChoiceCard(
    busy: Boolean,
    onClick: () -> Unit,
    content: @Composable ColumnScope.() -> Unit,
) {
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    Column(
        Modifier
            .fillMaxWidth()
            .clip(shape)
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, shape)
            .busyClickable(busy, onClick = onClick)
            .semantics(mergeDescendants = true) {}
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp),
        content = content,
    )
}

@Composable
private fun LessonCard(
    opening: PathOnboardingDraftOpening,
    busy: Boolean,
    onClick: () -> Unit,
) {
    ChoiceCard(busy, onClick) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            ReadyMark()
            Box(Modifier.weight(1f))
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(8.dp).clip(CircleShape).background(MaterialTheme.colorScheme.tertiary))
                Text(
                    stringResource(R.string.onboarding_choice_ready_now),
                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(opening.title, style = MaterialTheme.typography.titleMedium)
            Text(
                lessonOneFacts(opening.minutes.toInt()),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }
    }
}

/** The goal's questions and how long they take, from the draft's guide; a median answer takes about 10 seconds. */
private data class Tailor(
    val questions: Long,
    val testMinutes: Long?,
    val minutes: Long,
) {
    constructor(guide: OnboardingGuide) : this(
        questions = guide.planQuestions + guide.aboutYouQuestions,
        testMinutes = guide.testMinutes,
        minutes = (guide.planQuestions + guide.aboutYouQuestions + 5) / 6 + (guide.testMinutes ?: 0),
    )
}

@Composable
private fun TailorCard(
    tailor: Tailor,
    busy: Boolean,
    onClick: () -> Unit,
) {
    ChoiceCard(busy, onClick) {
        PlanLine()
        Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.onboarding_choice_tailor_first), style = MaterialTheme.typography.titleMedium)
                Text(
                    tailorFacts(tailor),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.zoonkType.data.withTabularFigures(),
                )
            }
            ListRowChevron()
        }
    }
}

@Composable
private fun tailorFacts(tailor: Tailor): String {
    val questions = tailor.questions.toInt()
    val what =
        when {
            tailor.testMinutes == null -> pluralStringResource(R.plurals.onboarding_choice_questions, questions, questions)
            questions == 0 -> stringResource(R.string.onboarding_choice_level_test)
            else -> pluralStringResource(R.plurals.onboarding_choice_questions_and_test, questions, questions)
        }
    val time = formatDuration(maxOf(1L, tailor.minutes) * 60, currentLocale())
    return factsLine(what, stringResource(R.string.wait_about_time, time))
}

/** A plan's line of stops as a picture, never a choice. */
@Composable
private fun PlanLine() {
    StopsLine(stops = PLAN_STOPS, next = -1, label = null, goesOn = true, fromEdge = true)
}

@Composable
private fun UnwrittenLesson(
    isExam: Boolean,
    minutes: Int?,
) {
    WaitPanel {
        Row(
            Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Box(
                Modifier.size(40.dp * glyphScale()).dashedBorder(2.dp, MaterialTheme.colorScheme.outline, CircleShape),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(R.drawable.ic_menu_book),
                    contentDescription = null,
                    modifier = Modifier.size(16.dp * glyphScale()),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            FlowRow(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalArrangement = Arrangement.Center,
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                Text(stringResource(R.string.wait_lesson_one), style = MaterialTheme.typography.titleSmall)
                minutes?.let {
                    val time = formatDuration(it * 60L, currentLocale())
                    Text(
                        stringResource(
                            if (isExam) R.string.onboarding_lesson_one_to_prepare else R.string.onboarding_lesson_one_to_write,
                            time,
                        ),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.zoonkType.data.withTabularFigures(),
                    )
                }
            }
        }
    }
}
