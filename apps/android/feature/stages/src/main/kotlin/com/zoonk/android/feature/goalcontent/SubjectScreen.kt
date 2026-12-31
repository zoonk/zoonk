package com.zoonk.android.feature.goalcontent

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Resource
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.ReportProblemMenu
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.stages.FarTopic
import com.zoonk.android.feature.stages.FarTopicSheet
import com.zoonk.android.feature.stages.FarTopicViewModel
import com.zoonk.android.feature.stages.PlanOp
import com.zoonk.android.feature.stages.PlanStore
import com.zoonk.android.feature.stages.optionalStudyLabel
import com.zoonk.android.feature.tutor.TutorAskButton
import com.zoonk.android.feature.tutor.TutorScope
import com.zoonk.android.feature.writing.ChooseOnLearn
import com.zoonk.android.feature.writing.choiceAction
import com.zoonk.android.feature.writing.formatPoints
import com.zoonk.android.feature.writing.gradingReturnsLine
import com.zoonk.android.feature.writing.toName
import com.zoonk.android.feature.writing.writingTaskName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.Facts
import com.zoonk.android.ui.components.InlineFailure
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatMinutes
import com.zoonk.android.ui.scaffold.DETAIL_GAP
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.PathSyllabusChapter
import com.zoonk.api.models.PathSyllabusSubject
import com.zoonk.api.models.WrittenPractice
import com.zoonk.api.models.WrittenPracticeSubjectsInner
import com.zoonk.api.models.WrittenPracticeSubjectsInnerAvailability
import com.zoonk.api.models.WrittenPracticeSubjectsInnerWriteActionsInner
import kotlinx.coroutines.launch
import kotlinx.datetime.toJavaLocalDate
import java.time.LocalDate
import java.util.UUID
import com.zoonk.api.models.WrittenPracticeSubjectsInnerWriteActionsInnerAvailability as WriteAvailability

@Composable
fun SubjectScreen(
    route: AppRoute.Subject,
    app: AppContainer,
    navigator: AppNavigator,
) {
    WithPlanGoal(app.learnerSummary.summary, navigator) { goal ->
        val report = rememberReportProblem(app, FeedbackTarget(screen = "subject"))
        val summary by app.learnerSummary.summary.collectShown()

        SubjectContent(
            goalId = goal.id,
            subjectKey = route.subjectKey,
            syllabus = app.plans.syllabus[goal.id],
            plans = app.plans,
            navigator = navigator,
            menu = { ReportProblemMenu(report) },
            ask = { key ->
                TutorAskButton(
                    TutorScope.Subject(goal.id.toString(), key, module = goal.kind != LearnerSummaryGoal.Kind.EXAM),
                    app,
                    navigator,
                )
            },
            mindMaps = summary.value?.places?.mindMaps == true,
            writeNow = rememberWriteNow(app, goal.id, navigator),
        )
    }
}

private fun PathSyllabus.subjectPage(key: String): PathSyllabusSubject? {
    subjects.firstOrNull { it.key == key }?.let { return it }
    val part = writtenPractice?.subjects?.firstOrNull { subject -> subject.points.tasks.any { it.key == key } } ?: return null
    return subjects.firstOrNull { it.writtenPart == part.points.name }
}

@Composable
internal fun SubjectContent(
    goalId: UUID,
    subjectKey: String,
    syllabus: Resource<PathSyllabus>,
    plans: PlanStore,
    navigator: AppNavigator,
    menu: (@Composable () -> Unit)? = null,
    ask: @Composable (String) -> Unit,
    mindMaps: Boolean = false,
    writeNow: WriteNow? = null,
) {
    val back: () -> Unit = { navigator.back() }
    val state by syllabus.collectShown()
    val scope = rememberCoroutineScope()

    ResourceScaffold(
        state,
        onBack = back,
        onRetry = { scope.launch { syllabus.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { value ->
        val subject = value.subjectPage(subjectKey)
        if (subject == null) {
            PageScaffold(onBack = back) { NotFoundMessage(onGoHome = { navigator.showRoot(AppTab.Learn) }, Modifier.padding(it)) }
        } else {
            val writes = viewModel(key = "subject-$goalId") { SubjectViewModel(plans, syllabus, goalId) }
            VisitOf(writes.visit)
            val hasMindMaps = mindMaps && !subject.isOnlyWritten(writtenSubject(value.writtenPractice, subject))
            val farTopics = viewModel(key = "far-topics-$goalId") { FarTopicViewModel(plans, goalId) }
            SubjectPage(
                syllabus = value,
                subject = subject,
                writes = writes.state,
                menu = menu,
                ask = { ask(subject.key) },
                actions =
                    SubjectActions(
                        back = back,
                        openChapter = { navigator.open(AppRoute.Chapter(it.toString())) },
                        restore = writes::restore,
                        setCadence = writes::setCadence,
                        openFarTopic = { chapter ->
                            chapter.skillId?.let {
                                farTopics.open(
                                    FarTopic(it, chapter.title, chapter.plannedLessons),
                                )
                            }
                        },
                        openMindMaps = { navigator.open(AppRoute.MindMaps(subject = subject.key)) }.takeIf { hasMindMaps },
                        openAnswer = { navigator.open(AppRoute.WritingAnswer(it.toString())) },
                        openEssay = { navigator.open(AppRoute.Essay(it.toString())) },
                        writeNow = writeNow,
                        openLearn = { navigator.showRoot(AppTab.Learn) },
                    ),
            )
            FarTopicSheet(farTopics, navigator) { navigator.open(AppRoute.Chapter(it.toString())) }
        }
    }
}

/** What the page's taps do; [openFarTopic] shows a far topic's lessons, written on the learner's tap. */
internal data class SubjectActions(
    val back: () -> Unit,
    val openChapter: (UUID) -> Unit,
    val restore: (List<String>) -> Unit,
    val setCadence: (WrittenPractice.Cadence) -> Unit,
    val openFarTopic: ((PathSyllabusChapter) -> Unit)? = null,
    val openMindMaps: (() -> Unit)? = null,
    val openAnswer: (UUID) -> Unit = {},
    /** An unfinished written task the learner asked for. */
    val openEssay: (UUID) -> Unit = {},
    /** A written part's main action. */
    val writeNow: WriteNow? = null,
    /** Learn asks the exam's open choices, which a written task can wait for. */
    val openLearn: () -> Unit = {},
)

internal data class SubjectWrites(
    val restoring: Boolean = false,
    val restoreFailed: Boolean = false,
    val tappedCadence: WrittenPractice.Cadence? = null,
    val cadenceFailed: Boolean = false,
)

/** The plan changes a subject's page makes, shown until the syllabus read after them lands. */
internal class SubjectViewModel(
    private val plans: PlanStore,
    private val syllabus: Resource<PathSyllabus>,
    private val goalId: UUID,
) : ViewModel() {
    /** The subject's visit: a change that didn't save says so only on it. */
    val visit = Visit()

    private var restoring by mutableStateOf(false)
    private var tappedCadence by mutableStateOf<WrittenPractice.Cadence?>(null)
    private val restoreFailure = visit.outcome<Unit>()
    private val cadenceFailure = visit.outcome<Unit>()

    val state get() = SubjectWrites(restoring, restoreFailure.value != null, tappedCadence, cadenceFailure.value != null)

    fun restore(areas: List<String>) {
        if (restoring) return
        restoring = true
        restoreFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            if (change(PlanOp.RestoreAreas(areas)) is MutationResult.Failed) restoreFailure.send(started, Unit)
            restoring = false
        }
    }

    fun setCadence(cadence: WrittenPractice.Cadence) {
        if (tappedCadence != null) return
        tappedCadence = cadence
        cadenceFailure.clear()
        val started = visit.number
        viewModelScope.launch {
            if (change(PlanOp.WrittenCadence(cadence.value)) is MutationResult.Failed) cadenceFailure.send(started, Unit)
            tappedCadence = null
        }
    }

    private suspend fun change(operation: PlanOp): MutationResult<*> {
        val result = plans.change(goalId, listOf(operation))
        if (result is MutationResult.Done) syllabus.refresh()
        return result
    }
}

@Composable
internal fun SubjectPage(
    syllabus: PathSyllabus,
    subject: PathSyllabusSubject,
    writes: SubjectWrites,
    actions: SubjectActions,
    menu: (@Composable () -> Unit)? = null,
    ask: (@Composable () -> Unit)? = null,
) {
    val written = writtenSubject(syllabus.writtenPractice, subject)
    val writeNow = actions.writeNow.takeIf { written != null }
    val next = subject.nextChapterId
    DetailPage(
        title = subject.shortName,
        onBack = actions.back,
        hero = { SubjectHero(syllabus, subject, written) },
        aside =
            if (written?.points?.range != null || subject.hasDetails(written)) {
                { SubjectAside(syllabus, subject, written) }
            } else {
                null
            },
        ask = ask,
        menu = menu,
        note = writeNow?.takeIf { it.failed }?.let { { InlineFailure(stringResource(R.string.essay_finish_failed)) } },
        action =
            when {
                next != null -> { modifier ->
                    if (writeNow != null && written != null) WriteBesideLesson(writeNow, written, actions.openEssay)
                    ContinueButton(started = subject.lessonsDone > 0, onClick = { actions.openChapter(next) }, modifier)
                }

                writeNow != null && written != null -> { modifier ->
                    WriteButton(writeNow, written, actions.openEssay, actions.openLearn, modifier)
                }

                else -> null
            },
    ) { asideBeside ->
        item(key = "not-planned", contentType = "notice") { NotPlannedNotice(subject, module = !syllabus.isExam, writes, actions) }
        subjectCovers(subject.covers)
        written?.let { subjectWritten(it, actions.openAnswer, standing = !asideBeside) }

        subjectChapters(subject, actions)

        item(key = "more", contentType = "more") { SubjectMore(syllabus, subject, actions, writes) }

        subjectMatrix(subject.matrix)
    }
}

@Composable
private fun SubjectHero(
    syllabus: PathSyllabus,
    subject: PathSyllabusSubject,
    written: WrittenPracticeSubjectsInner?,
) {
    DetailHero {
        Text(
            text = subject.shortName,
            modifier = Modifier.pageTitle(),
            style = MaterialTheme.typography.headlineMedium,
        )

        val info = if (written != null) writtenFacts(written) else subjectLead(syllabus, subject)
        (info + subjectScore(subject.share, subject.qualifyingParts))
            .takeIf { it.isNotEmpty() }
            ?.let { Facts(it) }
        listOfNotNull(knownLine(subject), alsoInLine(syllabus.sharedExams, subject.sharedWith)).forEach {
            Text(text = it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        if (!subject.isOnlyWritten(written)) SubjectReadouts(subject, Modifier.padding(top = 16.dp))
    }
}

/**
 * What the test asks for: its questions, their line limit when they share one, its points, its time and its minimum, which
 * the estimated score shows once there is one.
 */
@Composable
private fun writtenFacts(written: WrittenPracticeSubjectsInner): List<String> {
    val locale = currentLocale()
    val lines =
        written.points.tasks
            .map { it.writingTask?.lines?.toInt() }
            .distinct()
            .singleOrNull()
    return listOfNotNull(
        written.questions?.toInt()?.let { pluralStringResource(R.plurals.goalcontent_question_count, it, it) },
        lines?.let { pluralStringResource(R.plurals.essay_up_to_lines, it, it) },
        written.points.max?.let { stringResource(R.string.essay_points, formatPoints(it, locale)) },
        written.minutes?.let { formatMinutes(it.toInt(), locale) },
        minimumLine(written.points).takeIf { written.points.range == null },
    )
}

@Composable
internal fun factsStyle() = MaterialTheme.zoonkType.data

@Composable
private fun subjectLead(
    syllabus: PathSyllabus,
    subject: PathSyllabusSubject,
): List<String> {
    val kind =
        when {
            subject.isExtra -> {
                optionalStudyLabel(syllabus.hasNotice == true, syllabus.examDocument)
            }

            subject.group != null -> {
                subject.group
            }

            subject.source == PathSyllabusSubject.Source.NOTICE && syllabus.fromMaterial -> {
                stringResource(
                    R.string.goalcontent_from_material,
                )
            }

            else -> {
                null
            }
        }
    return if (subject.qualifyingParts.isNullOrEmpty()) listOfNotNull(kind) else emptyList()
}

@Composable
internal fun knownLine(subject: PathSyllabusSubject): String? {
    val topicsKnown = subject.topicsKnown
    return when {
        topicsKnown != null && subject.topics.isNotEmpty() -> {
            topicsKnown.toInt().takeIf { it > 0 }?.let { pluralStringResource(R.plurals.goalcontent_topics_known_skipped, it, it) }
        }

        subject.lessonsKnown > 0 -> {
            pluralStringResource(R.plurals.goalcontent_lessons_known_skipped, subject.lessonsKnown.toInt(), subject.lessonsKnown.toInt())
        }

        else -> {
            null
        }
    }
}

private val WrittenPracticeSubjectsInnerWriteActionsInner.status: String?
    get() =
        when (val availability = availability) {
            is WriteAvailability.WrittenPracticeSubjectsItemWriteActionsItemAvailabilityUnknownValue -> null
            is WriteAvailability.WritingAvailabilityOpenValue -> availability.value.status.value
            is WriteAvailability.WrittenPracticeSubjectsItemWriteActionsItemAvailabilityTomorrowValue -> availability.value.status.value
            is WriteAvailability.WrittenPracticeSubjectsItemWriteActionsItemAvailabilityNeedsChoiceValue -> availability.value.status.value
        }

private val WrittenPracticeSubjectsInnerWriteActionsInner.choiceGroups: List<String>
    get() =
        (availability as? WriteAvailability.WrittenPracticeSubjectsItemWriteActionsItemAvailabilityNeedsChoiceValue)
            ?.value
            ?.choiceGroups
            .orEmpty()

/** The exam choices some of the part's tasks wait for, and whether every task does, so there's nothing to write until they're made. */
private data class PendingChoice(
    val all: Boolean,
    val groups: List<String>,
    /** The one task that waits when others don't. */
    val task: WrittenPracticeSubjectsInnerWriteActionsInner?,
)

private fun pendingChoice(written: WrittenPracticeSubjectsInner): PendingChoice? {
    val actions = written.writeActions.orEmpty()
    if (actions.isEmpty()) {
        return written.availability
            ?.takeIf { it.status == WrittenPracticeSubjectsInnerAvailability.Status.NEEDS_CHOICE }
            ?.let { PendingChoice(all = true, it.choiceGroups, task = null) }
    }
    val waiting = actions.filter { it.status == NEEDS_CHOICE }
    val groups = waiting.flatMap { it.choiceGroups }.distinct()
    if (groups.isEmpty()) return null
    return PendingChoice(all = waiting.size == actions.size, groups, waiting.singleOrNull())
}

/**
 * Writing, beside the next lesson of a subject the exam also asks in writing: knowing it comes first. It's away while
 * there's nothing to write, as when today's grading is used.
 */
@Composable
private fun WriteBesideLesson(
    writeNow: WriteNow,
    written: WrittenPracticeSubjectsInner,
    openEssay: (UUID) -> Unit,
) {
    val actions = written.writeActions.orEmpty()
    val unfinished = actions.firstOrNull { it.status == CONTINUE }?.blockId
    val next = actions.firstOrNull { it.status == AVAILABLE }?.taskKey
    if (unfinished == null && next == null) return

    OutlinedButton(onClick = { if (unfinished != null) openEssay(unfinished) else writeNow.write(next) }, busy = writeNow.busy) {
        Text(stringResource(R.string.essay_write))
    }
}

/** When grading is used up for today on every task that waits for no exam choice, the first day one returns. */
private fun returnsOn(actions: List<WrittenPracticeSubjectsInnerWriteActionsInner>): LocalDate? {
    val days =
        actions.filter { it.status != NEEDS_CHOICE }.map {
            (it.availability as? WriteAvailability.WrittenPracticeSubjectsItemWriteActionsItemAvailabilityTomorrowValue)
                ?.value
                ?.returnsOn
        }
    if (days.isEmpty() || days.any { it == null }) return null
    return days.filterNotNull().minOf { it.toJavaLocalDate() }
}

/**
 * A written part's main action is writing: an unfinished task opens where it was left, a task
 * waiting for an exam choice leads to Learn, where it's made, and once the day's grading is used for
 * every task the bar says when it returns instead of offering a tap that would be refused.
 */
@Composable
@Suppress("MainActionInPage") // Placed in the page's bar, with what stands in the way.
private fun WriteButton(
    writeNow: WriteNow,
    written: WrittenPracticeSubjectsInner,
    openEssay: (UUID) -> Unit,
    openLearn: () -> Unit,
    modifier: Modifier,
) {
    val actions = written.writeActions.orEmpty()
    val unfinished = actions.firstOrNull { it.status == CONTINUE }?.blockId

    if (unfinished != null) {
        Button(onClick = { openEssay(unfinished) }, modifier = modifier, size = ButtonSize.Large) {
            Text(stringResource(R.string.essay_continue))
        }
        return
    }
    val choice = pendingChoice(written)
    if (choice?.all == true) {
        Button(onClick = openLearn, modifier = modifier, size = ButtonSize.Large) { Text(choiceAction(choice.groups)) }
        return
    }
    val returns = returnsOn(actions)
    // The bar's modifier sizes the action within the bar, so it goes on the outermost piece.
    Column(modifier, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        choice?.let { pending ->
            val task =
                pending.task?.let { only ->
                    writingTaskName(
                        only.writingTask?.toName(),
                        written.points.tasks
                            .firstOrNull { it.key == only.taskKey }
                            ?.name ?: only.taskKey,
                    )
                }
            ChooseOnLearn(pending.groups, onChoose = openLearn, task = task)
        }
        if (returns != null) {
            Row(
                Modifier.fillMaxWidth().heightIn(min = 48.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(painterResource(R.drawable.ic_schedule), null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    gradingReturnsLine(returns),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            return@Column
        }
        // Core lists the one written longest ago first. Without a key the goal would pick any paper's.
        val next = actions.firstOrNull { it.status == AVAILABLE }?.taskKey
        Button(onClick = { writeNow.write(next) }, modifier = Modifier.fillMaxWidth(), busy = writeNow.busy, size = ButtonSize.Large) {
            Text(stringResource(R.string.essay_write))
        }
    }
}

internal fun LazyListScope.sectionTitle(
    key: String,
    title: @Composable () -> String,
    detail: @Composable () -> String? = { null },
) {
    item(key = key, contentType = "section-title") {
        SectionHeader(title(), Modifier.padding(horizontal = PAGE_PADDING).padding(top = DETAIL_GAP, bottom = 4.dp), detail = detail())
    }
}

private const val AVAILABLE = "available"
private const val CONTINUE = "continue"
private const val NEEDS_CHOICE = "needsChoice"
