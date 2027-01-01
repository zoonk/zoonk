package com.zoonk.android.feature.catalog

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import coil3.compose.AsyncImage
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.AnalyticsEvent
import com.zoonk.android.data.LocalEventTracker
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.components.AnswerOption
import com.zoonk.android.ui.components.AnswerOptionGroup
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.FirstLineIcon
import com.zoonk.android.ui.components.ForwardIcon
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.NumberKeys
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PickKeyOptions
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.cardColor
import com.zoonk.android.ui.components.flagEmoji
import com.zoonk.android.ui.components.glyphInk
import com.zoonk.android.ui.components.layoutTarget
import com.zoonk.android.ui.components.textIconSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.varietyName
import com.zoonk.android.ui.richtext.RichInlineText
import com.zoonk.android.ui.richtext.RichText
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.CatalogFirstQuestion
import com.zoonk.api.models.CatalogTryLesson
import com.zoonk.api.models.ExamPage
import com.zoonk.api.models.ExamPageJob
import com.zoonk.api.models.LearnerSummaryGoal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.util.UUID

/** Main's readable column (`max-w-column`) on any window. */
internal val COLUMN_WIDTH = 640.dp

/** A visitor reads "no account needed" notes; a learner or guest already has one, and while the session is read nobody does. */
@Composable
internal fun isVisitor(app: AppContainer): Boolean {
    val session by app.sessions.state.collectAsStateWithLifecycle()
    return session is SessionState.SignedOut
}

/** Main offers "Continue your plan" when a goal already follows the course, since starting again would only lead back to it. */
@Composable
internal fun followsCourse(
    app: AppContainer,
    courseId: String,
): Boolean {
    val summary by app.learnerSummary.summary.collectShown()
    return summary.value?.goalOnCourse(courseId) != null
}

/** Main's `CourseContinueLink`: where "Continue your plan" goes, so it never waits on the start page's redirect. */
internal sealed interface CourseContinue {
    data class Setup(
        val goalId: String,
    ) : CourseContinue

    data object Learn : CourseContinue

    /** Another goal is the active one: make this one active first, as the goal switcher does. */
    data class Switch(
        val goalId: UUID,
    ) : CourseContinue
}

internal fun courseContinue(goal: LearnerSummaryGoal): CourseContinue =
    when {
        goal.isSettingUp -> CourseContinue.Setup(goal.id.toString())
        goal.isActive -> CourseContinue.Learn
        else -> CourseContinue.Switch(goal.id)
    }

/**
 * Main's `CourseContinueLink` switch: Learn opens once the goal is saved, on the visit that tapped. The save runs in the
 * app's scope, so leaving the page doesn't cut it short; what it leads to ([switched]: saved or not) belongs to the
 * page's visit, so leaving first opens nothing and says nothing.
 */
internal class SwitchThenToday(
    private val appScope: CoroutineScope,
    private val switch: suspend (UUID) -> Boolean?,
) : ViewModel() {
    val visit = Visit()

    /** Whether the goal tapped was saved; null while none is owed. */
    val switched = visit.outcome<Boolean>()

    fun switchTo(goalId: UUID) {
        val started = visit.number
        appScope.launch {
            val saved = switch(goalId) ?: return@launch
            switched.send(started, saved)
        }
    }
}

/** A language course's flag, else its picture, else main's neutral `SubjectIcon`. */
@Composable
internal fun CourseMark(
    app: AppContainer,
    imageUrl: String?,
    languageFlag: String?,
    targetLanguage: String?,
    size: Dp = textIconSize(MARK_SIZE),
) {
    val flag = languageFlag?.let(::flagEmoji)
    val context = LocalContext.current

    when {
        flag != null -> {
            val label = targetLanguage?.let { varietyName(it, null, currentLocale()) }.orEmpty()

            Box(Modifier.size(size).clearAndSetSemantics { contentDescription = label }, contentAlignment = Alignment.Center) {
                Text(flag, style = MaterialTheme.typography.headlineMedium)
            }
        }

        imageUrl != null -> {
            AsyncImage(
                model = app.images.request(context, imageUrl, null),
                imageLoader = app.images.loader,
                contentDescription = null,
                modifier =
                    Modifier
                        .size(size)
                        .clip(MaterialTheme.shapes.small)
                        .background(MaterialTheme.colorScheme.surfaceContainerHighest),
            )
        }

        else -> {
            Box(
                modifier =
                    Modifier
                        .size(size)
                        .background(MaterialTheme.colorScheme.surfaceContainerHigh, MaterialTheme.shapes.small),
                contentAlignment = Alignment.Center,
            ) {
                Icon(
                    painterResource(R.drawable.ic_library_books),
                    contentDescription = null,
                    modifier = Modifier.size(size / 2),
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
internal fun LineWithIcon(
    @DrawableRes icon: Int,
    text: String,
    modifier: Modifier = Modifier,
    color: Color = MaterialTheme.colorScheme.onSurfaceVariant,
    style: TextStyle = MaterialTheme.typography.bodyMedium,
) {
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FirstLineIcon(
            icon,
            style,
            textIconSize(ICON_SIZE),
            modifier = Modifier.glyphInk(icon),
        )
        ReadingText(text, Modifier.alignByBaseline(), color = color, style = style)
    }
}

@Composable
internal fun PlanLine(startsHere: Boolean) {
    val line = stringResource(if (startsHere) R.string.catalog_plan_line_chapter else R.string.catalog_plan_line)
    LineWithIcon(icon = R.drawable.ic_map, text = line)
}

/**
 * Main's start block: "Start course" (or "Continue your plan" for a goal that follows the course),
 * "Try a lesson" where the page has one to scroll to, and the visitor's note under them.
 */
@Composable
@Suppress("MainActionInPage") // A public course's page, whose bar shows once this scrolled away.
internal fun StartActions(
    app: AppContainer,
    navigator: AppNavigator,
    courseId: String,
    modifier: Modifier = Modifier,
    chapterId: String? = null,
    exam: ExamPage? = null,
    note: String? = null,
    showTryLesson: Boolean = false,
    secondary: Boolean = false,
) {
    val summary by app.learnerSummary.summary.collectShown()
    val goals = summary.value?.goalsOnCourse(courseId).orEmpty()
    val goal = goals.firstOrNull()
    val follows = goal != null
    // Someone whose plan names none of these jobs has one that stands for them all.
    val jobs =
        exam?.jobStarts.orEmpty().let { starts ->
            if (goals.isEmpty() || starts.any { job -> goals.any { it.examJobId == job.id } }) starts else emptyList()
        }
    val visitorNote = if (isVisitor(app)) stringResource(R.string.catalog_start_free) else null
    val saving by app.goalSwitch.saving.collectAsStateWithLifecycle()
    val continuing = LocalCatalogContinuation.current
    val continuePlan: (LearnerSummaryGoal) -> Unit = {
        when (val next = courseContinue(it)) {
            is CourseContinue.Setup -> navigator.open(AppRoute.GoalSetup(next.goalId))
            CourseContinue.Learn -> navigator.showRoot(AppTab.Learn)
            is CourseContinue.Switch -> continuing.switchTo(next.goalId)
        }
    }

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (jobs.isEmpty()) {
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                val start: () -> Unit = {
                    if (goal == null) {
                        navigator.open(AppRoute.CourseStart(courseId, chapterId = chapterId, job = exam?.onlyJob?.name))
                    } else {
                        continuePlan(goal)
                    }
                }

                val target =
                    Modifier.pageStart().layoutTarget(
                        if (goal ==
                            null
                        ) {
                            "course-start:$courseId:${chapterId.orEmpty()}"
                        } else {
                            "goal:${goal.id}"
                        },
                    )
                val label = stringResource(if (follows) R.string.catalog_continue_plan else R.string.catalog_start_course)
                if (secondary) {
                    OutlinedButton(onClick = start, modifier = target, busy = saving, trailingIcon = ForwardIcon) { Text(label) }
                } else {
                    Button(onClick = start, modifier = target, busy = saving, trailingIcon = ForwardIcon) { Text(label) }
                }

                if (showTryLesson) {
                    val scope = rememberCoroutineScope()
                    val showBlock = LocalShowBlock.current
                    OutlinedButton(onClick = { scope.launch { showBlock("try") } }) {
                        Text(stringResource(R.string.catalog_try_lesson))
                    }
                }
            }
        }

        if (exam != null && jobs.isNotEmpty()) {
            JobStarts(exam, jobs, goals, Modifier.pageStart()) { job ->
                val started = goals.find { it.examJobId == job.id }
                when {
                    started == null -> navigator.open(AppRoute.CourseStart(courseId, job = job.name))
                    !saving -> continuePlan(started)
                }
            }
        }

        (note ?: visitorNote)?.let {
            ReadingText(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
        }
    }
}

/**
 * An exam's jobs, phases or papers, each started from a card by its name, with its own pay and day under it when they differ.
 * The ones the learner has a plan for continue it.
 */
@Composable
private fun JobStarts(
    exam: ExamPage,
    jobs: List<ExamPageJob>,
    goals: List<LearnerSummaryGoal>,
    modifier: Modifier = Modifier,
    onOpen: (ExamPageJob) -> Unit,
) {
    Column(modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        jobs.forEach { job ->
            val studied = goals.any { it.examJobId == job.id }
            OutlinedCard(
                onClick = { onOpen(job) },
                modifier = Modifier.fillMaxWidth(),
                containerColor = if (studied) MaterialTheme.colorScheme.surfaceContainerHigh else cardColor,
            ) {
                Row(
                    Modifier.padding(16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(job.name, style = MaterialTheme.typography.titleMedium)
                        val note =
                            if (studied) {
                                stringResource(R.string.catalog_continue_plan)
                            } else {
                                factsLine(
                                    examPay(job.pay.takeIf { exam.pay == null }),
                                    if (exam.examDate == null) examDay(job.examDate, job.examDateExpected) else null,
                                )
                            }
                        note.ifEmpty { null }?.let {
                            Text(
                                it,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                style = MaterialTheme.typography.bodyMedium,
                            )
                        }
                    }
                    ListRowChevron()
                }
            }
        }
    }
}

/** Main's `LessonProgressSwitch`: whether the learner started [lessonId], read each time its page shows. */
@Composable
internal fun CatalogStore.isStarted(lessonId: String?): Boolean =
    lessonId != null &&
        lessonStarted[lessonId]
            .collectShown()
            .value.value == true

/** Main's `TryLesson` card: the lesson's first question, answered right here, which opens the lesson with that answer. */
@Composable
internal fun TryLessonCard(
    app: AppContainer,
    navigator: AppNavigator,
    tryLesson: CatalogTryLesson,
    started: Boolean,
    modifier: Modifier = Modifier,
    showTitle: Boolean = true,
    lessonTitle: String? = null,
) {
    val locale = currentLocale()

    OutlinedCard(modifier.widthIn(max = COLUMN_WIDTH)) {
        Column(Modifier.padding(20.dp)) {
            if (showTitle && !started) {
                // Main's `text-label`: uppercase for the eye, as written for TalkBack.
                val title = stringResource(R.string.catalog_try_lesson)
                Text(
                    text = title.uppercase(locale),
                    modifier =
                        Modifier.clearAndSetSemantics {
                            heading()
                            text = AnnotatedString(title)
                        },
                    color = MaterialTheme.zoonk.faint,
                    style = MaterialTheme.zoonkType.label,
                )
                Spacer(Modifier.size(4.dp))
            }
            Text(
                text =
                    stringResource(
                        R.string.catalog_try_place,
                        lessonTitle ?: tryLesson.chapterTitle,
                        formatNumber(tryLesson.number.toDouble(), locale),
                    ),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
            )
            Spacer(Modifier.size(20.dp))
            FirstQuestion(app, navigator, tryLesson.lessonId.toString(), tryLesson.screen, started, secondary = true)
        }
    }
}

/** A started lesson offers to go on instead (main's `ContinueLesson`), a secondary action on a page with its own start. */
@Composable
internal fun FirstQuestion(
    app: AppContainer,
    navigator: AppNavigator,
    lessonId: String,
    screen: CatalogFirstQuestion,
    started: Boolean,
    secondary: Boolean = false,
) {
    if (started) {
        ContinueLesson(
            onContinue = { navigator.open(AppRoute.Lesson(lessonId, fromCatalog = true)) },
            secondary = secondary,
        )
        return
    }

    Column {
        if (!secondary) {
            Eyebrow(
                icon = if (screen.guess) R.drawable.ic_casino else R.drawable.ic_auto_awesome,
                text = stringResource(if (screen.guess) R.string.catalog_guess_chip else R.string.catalog_quick_question),
            )
        }

        screen.context?.let { context ->
            Spacer(Modifier.size(12.dp))
            RichText(context, style = MaterialTheme.typography.bodyLarge.copy(color = MaterialTheme.colorScheme.onSurfaceVariant))
        }

        Spacer(Modifier.size(8.dp))
        RichText(screen.question, style = MaterialTheme.typography.titleLarge)
        Spacer(Modifier.size(20.dp))

        val analytics = LocalEventTracker.current
        val answer = { optionId: String ->
            analytics.track(AnalyticsEvent.HookAnswered(lessonId))
            navigator.open(AppRoute.Lesson(lessonId, firstAnswer = optionId, fromCatalog = true))
        }
        // As in the lesson it opens, a number key answers with its option.
        NumberKeys {
            PickKeyOptions(screen.options.size, enabled = true, onPick = { answer(screen.options[it].id) }) {
                AnswerOptionGroup {
                    screen.options.forEachIndexed { index, option ->
                        AnswerOption(
                            marker = index + 1,
                            picked = false,
                            result = null,
                            onClick = { answer(option.id) },
                            role = Role.Button,
                        ) {
                            RichInlineText(option.text, style = MaterialTheme.typography.bodyLarge)
                        }
                    }
                }
            }
        }

        Spacer(Modifier.size(20.dp))

        val note = stringResource(R.string.catalog_answer_starts_lesson)
        Text(note, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
@Suppress("MainActionInPage") // A public lesson's page, whose bar shows once this scrolled away.
private fun ContinueLesson(
    onContinue: () -> Unit,
    secondary: Boolean,
) {
    val label = stringResource(R.string.catalog_continue_lesson)

    Column {
        Text(
            stringResource(R.string.catalog_lesson_started),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyLarge,
        )
        Spacer(Modifier.size(20.dp))
        if (secondary) OutlinedButton(onClick = onContinue) { Text(label) } else Button(onClick = onContinue) { Text(label) }
    }
}

@Composable
internal fun SectionTitle(
    title: String,
    modifier: Modifier = Modifier,
    facts: String? = null,
) {
    FlowRow(modifier, horizontalArrangement = Arrangement.spacedBy(12.dp), itemVerticalAlignment = Alignment.CenterVertically) {
        Text(title, modifier = Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        if (facts != null) {
            Text(
                facts,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.zoonkType.data.withTabularFigures(),
            )
        }
    }
}

@Composable
internal fun CheckLines(lines: List<String>) {
    Column(Modifier.widthIn(max = COLUMN_WIDTH), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        lines.forEach { line ->
            LineWithIcon(R.drawable.ic_check, line, color = MaterialTheme.colorScheme.onSurface, style = MaterialTheme.typography.bodyLarge)
        }
    }
}

private val MARK_SIZE = 40.dp
private val ICON_SIZE = 16.dp
