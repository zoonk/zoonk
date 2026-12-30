package com.zoonk.android.feature.stages

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.app.shell.rememberGoalSelection
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.goalcontent.PlanSyllabusSection
import com.zoonk.android.feature.goalcontent.WriteNow
import com.zoonk.android.feature.goalcontent.hasSubjectPages
import com.zoonk.android.feature.goalcontent.rememberWriteNow
import com.zoonk.android.feature.home.LearnRead
import com.zoonk.android.feature.home.LearnWeekSheet
import com.zoonk.android.feature.home.daysThisWeek
import com.zoonk.android.feature.home.studiedWeek
import com.zoonk.android.feature.language.AlphabetRow
import com.zoonk.android.feature.language.alphabetSkip
import com.zoonk.android.feature.tutor.TutorPlanChange
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.OpeningDay
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rememberOpeningDay
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.BarNoteRoom
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.GoalPreparation
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LanguageProgress
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathChapter
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanChange
import kotlinx.coroutines.launch
import kotlin.math.min
import kotlin.time.toJavaInstant

class PlanLinks(
    private val navigator: AppNavigator,
    private val page: PlanPageState,
    private val openFarTopic: ((FarTopic) -> Unit)? = null,
    /** "Write" where the estimate waits on the written part. */
    val writeNow: WriteNow? = null,
    private val leaving: () -> Unit = {},
) : PathListLinks {
    val hasExam: Boolean get() = page.isExam

    fun certificates(codes: List<String>) = open(codes.singleOrNull()?.let { AppRoute.Certificate(it) } ?: AppRoute.Certificates)

    fun chapter(chapterId: String) =
        open(
            if (page.goal.kind ==
                LearnerSummaryGoal.Kind.LANGUAGE
            ) {
                AppRoute.LanguageUnit(chapterId)
            } else {
                AppRoute.Chapter(chapterId)
            },
        )

    override fun challenge(planItemId: String) = open(AppRoute.Challenge(planItemId))

    /** A far topic opens its sheet, any other chapter its page. */
    override fun chapter(chapter: PathChapter): (() -> Unit)? {
        val skillId = chapter.skillId
        val chapterId = chapter.chapterId?.toString()
        return when {
            chapter.writing && skillId != null -> farTopic(FarTopic(skillId, chapter.title, chapter.lessonsTotal))
            chapterId != null -> ({ chapter(chapterId) })
            else -> null
        }
    }

    /** A unit's call held by a study day: its setup, in that day's session. */
    override fun call(
        blockId: String,
        sessionId: String,
    ) = open(AppRoute.Checkpoint(blockId, sessionId))

    fun exam() = open(AppRoute.Exam())

    fun course(courseId: String) = open(AppRoute.CatalogCourse(courseId))

    fun buddy() = open(AppRoute.Buddy())

    fun subject(key: String) = open(AppRoute.Subject(key))

    fun speaking() = open(AppRoute.Speaking())

    fun focusTest() = open(AppRoute.FocusTest(page.goal.id.toString()))

    fun placementTest(levelTest: Boolean) =
        open(if (levelTest) AppRoute.LevelTest(page.goal.id.toString()) else AppRoute.PlacementTest(page.goal.id.toString()))

    /** Null where the page shows no far topic's sheet. */
    fun farTopic(topic: FarTopic): (() -> Unit)? =
        openFarTopic?.let { open ->
            {
                leaving()
                open(topic)
            }
        }

    /** These links run [close] before leaving, so a sheet they're in doesn't stay over the page they open. */
    fun closing(close: () -> Unit) =
        PlanLinks(
            navigator,
            page,
            openFarTopic,
            writeNow,
        ) { close() }

    fun open(route: AppRoute) {
        leaving()
        navigator.open(route)
    }
}

@Composable
internal fun PlanPage(
    page: PlanPageState,
    app: AppContainer,
    navigator: AppNavigator,
    viewModel: PlanViewModel,
    farTopics: FarTopicViewModel,
    focus: String?,
) {
    val syllabus by app.plans.syllabus[page.goal.id].collectShown()
    var sheet by rememberSaveable(page.goal.id) { mutableStateOf<StagesSheet?>(null) }
    val isLanguage = page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE
    val standing =
        if (isLanguage) {
            app.languageProgress.progress[page.goal.id]
                .collectShown()
                .value.value
                ?.let { Standing.Language(it) }
        } else {
            standingOf(
                page,
                app.plans.progress[page.goal.id]
                    .collectShown()
                    .value.value,
                syllabus.value,
            )
        }
    val alphabet =
        if (sheet == StagesSheet.Chapters && isLanguage) {
            app.alphabet.units[page.goal.id]
                .collectShown()
                .value.value
                ?.alphabet
        } else {
            null
        }
    val isSaving by viewModel.isSaving.collectAsStateWithLifecycle()
    val renameDialog by viewModel.rename.collectAsStateWithLifecycle()
    val nextLevel = viewModel.nextLevel
    val end =
        if (page.plan.state == Plan.State.FINISHED || page.isExam) {
            app.plans.end[page.goal.id]
                .collectShown()
                .value.value
        } else {
            null
        }
    val claim = viewModel(key = "certificate-claim-${page.goal.id}") { CertificateClaimModel(app.certificates, page.goal.id) }
    VisitOf(claim.visit)
    val skip = if (isLanguage) alphabetSkip(page.goal.id, app.alphabet) else null
    skip?.let { VisitOf(it.visit) }
    ActOn(claim.opened, navigator::open)
    val editorPage = remember(page.goal, page.plan) { page.editorState() }
    var editing by rememberSaveable {
        mutableStateOf(
            hasPlanChoices(editorPage) && (focus == ADJUST || focus == ADJUST_CHOICES || focus == ADJUST_AUDIENCE),
        )
    }
    var editingAt by rememberSaveable {
        mutableStateOf(
            when (focus) {
                ADJUST_CHOICES -> PlanSection.Choices
                ADJUST_AUDIENCE -> PlanSection.Audience
                else -> null
            },
        )
    }
    var choosingFocus by rememberSaveable { mutableStateOf(focus == CHOOSE_FOCUS) }
    val links = PlanLinks(navigator, page, farTopics::open, rememberWriteNow(app, page.goal.id, navigator))
    val edits =
        planEdits(viewModel, onCreateAccount = {
            editing = false
            navigator.open(AppRoute.Login)
        }) { choosingFocus = true }
    val report =
        rememberReportProblem(
            app,
            FeedbackTarget(screen = "plan", contentKind = FeedbackSubmissionContext.ContentKind.PLAN, contentId = page.plan.planId),
        )

    val rebuild = rememberRebuildNotice(page.goal, app)

    val rename = GoalRename(renameDialog, viewModel::openRename, viewModel::closeRename, viewModel::rename)
    val adjust: ((PlanSection?) -> Unit)? =
        if (hasPlanChoices(editorPage)) {
            { section ->
                viewModel.forgetLatest()
                editingAt = section
                editing = true
            }
        } else {
            null
        }
    val slot =
        SlotHost(
            nextLevel = nextLevel,
            onKeepGoing = viewModel::keepGoing,
            certificates = end?.certificates,
            claimingCertificate = claim.claiming,
            claimFailed = claim.failed,
            onCertificate = {
                val certificates = end?.certificates
                when {
                    certificates == null -> {}

                    certificates.unclaimed.isNotEmpty() -> {
                        claim.claim()
                    }

                    else -> {
                        links.certificates(certificates.earned.map { it.code })
                    }
                }
            },
        )
    val structure = syllabus.value?.takeIf { it.hasSubjectPages }
    val products =
        page.plan.productCourses
            .orEmpty()
            .filter { it.chapters.isNotEmpty() }
    val hasChapters = products.isNotEmpty() || page.plan.stages.any { it.chapters.isNotEmpty() } || structure != null
    val onSwitchGoal = rememberGoalSelection(app)
    val exam = page.plan.examDate
    val examOver =
        page.isExam && page.plan.state == null && page.plan.keepsStudying != true &&
            (exam?.over == true || rememberOpeningDay(exam?.overAt?.toJavaInstant()) == OpeningDay.Open)
    AllStages(
        app,
        page,
        syllabus.value,
        links,
        back = { navigator.back() },
        menu = {
            GoalMenu(page.goal, viewModel.resumeFailure == ResumeFailure.GoalLimit, isSaving, viewModel::setStatus, rename) { closing ->
                PlanItems(
                    page,
                    links,
                    report,
                    hasChapters,
                    end
                        ?.certificates
                        ?.earned
                        .orEmpty()
                        .map { it.code },
                    { sheet = it },
                    closing,
                )
                HorizontalDivider()
            }
        },
        notes = {
            PlanNotes(page, links, edits, slot, viewModel.slotState, rebuild)
        },
        bar = { room ->
            if (page.isPaused) {
                ResumeGoalBar(page.summary.goals, onSwitchGoal, isSaving, viewModel.resumeFailure, room) {
                    viewModel.setStatus(LearnerSummaryGoal.Status.ACTIVE)
                }
            } else if (examOver) {
                ExamOverBar(page, edits, archiving = isSaving, onArchive = { viewModel.setStatus(LearnerSummaryGoal.Status.ARCHIVED) })
            }
        },
        standing = standing?.let { { sheet = StagesSheet.Standing } },
        adjust = adjust?.takeIf { page.plan.state != Plan.State.FINISHED }?.let { { it(null) } },
        examDate = page.plan.examDate?.let { { sheet = StagesSheet.ExamDate } },
    )

    val close = { sheet = null }
    val leaving = links.closing(close)
    when (sheet) {
        StagesSheet.Chapters -> {
            TitledSheet(chaptersTitle(page), onDismiss = close) {
                adjust?.let { open ->
                    PlanAudienceRow(page.goal.audience, {
                        close()
                        open(PlanSection.Audience)
                    }, Modifier.bleed(LIST_ITEM_INSET))
                }
                alphabet?.let { shown -> skip?.let { AlphabetRow(shown, page.goal.id, it, leaving::open) } }
                products.forEach { ProductCourseSection(it, leaving) }
                val chapters = remember(page.plan.stages) { planChapters(page.plan.stages.flatMap { it.chapters }) }
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    chapters.forEachIndexed { index, chapter ->
                        if (index > 0) ListDivider()
                        PathChapterRow(chapter, leaving, indent = 0.dp)
                    }
                }
                structure?.let {
                    PlanSyllabusSection(
                        it,
                        onOpenSubject = leaving::subject,
                        choices = page.plan.examChoices,
                        modifier = Modifier.bleed(LIST_ITEM_INSET),
                    )
                }
            }
        }

        StagesSheet.Skipped -> {
            if (page.plan.skipped.rows
                    .isNotEmpty()
            ) {
                TitledSheet(stringResource(R.string.plan_skipped_lessons), onDismiss = close) {
                    PlanSkippedSection(page.plan.skipped, edits)
                }
            }
        }

        StagesSheet.Standing -> {
            standing?.let { StandingSheet(page, it, leaving, close) }
        }

        StagesSheet.Week -> {
            StagesWeek(app, page, leaving, close)
        }

        StagesSheet.ExamDate -> {
            page.plan.examDate?.let { examDate ->
                ExamDateSheet(
                    examDate,
                    onPick = { date ->
                        close()
                        edits.change(PlanPart.Date, listOf(PlanOp.TargetDate(date)), PlanAsker.SaysFailure)
                    },
                    onDismiss = close,
                )
            }
        }

        null -> {}
    }

    if (editing) {
        PlanEditor(
            page = editorPage,
            edits = edits,
            section = editingAt,
            onDismiss = { editing = false },
        )
    }

    if (choosingFocus) {
        val closeFocus: () -> Unit = {
            choosingFocus = false
            if (focus == CHOOSE_FOCUS) navigator.open(AppRoute.Plan())
        }
        ChooseFocusSheet(
            page = editorPage,
            edits = edits,
            onFocusTest = {
                closeFocus()
                editing = false
                links.focusTest()
            },
            onDismiss = closeFocus,
        )
    }

    FarTopicSheet(farTopics, navigator) { links.chapter(it.toString()) }
}

/** Main's `?focus=` arrivals, as Learn's and the tutor's links open the Plan. */
private const val ADJUST = "adjust"

private const val ADJUST_CHOICES = "choices"

private const val ADJUST_AUDIENCE = "audience"

private const val CHOOSE_FOCUS = "choose"

@Composable
internal fun chaptersTitle(page: PlanPageState) =
    stringResource(if (page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE) R.string.plan_units else R.string.goalcontent_chapters)

internal fun planChapters(chapters: List<PathChapter>): List<PathChapter> =
    chapters
        .groupBy { chapter ->
            if (chapter.skills.isNotEmpty()) "known" else chapter.chapterId?.toString() ?: chapter.skillId?.toString() ?: chapter.key
        }.map { (id, parts) ->
            parts.first().copy(
                key = id,
                lessonsDone = parts.sumOf { it.lessonsDone },
                lessonsTotal = parts.sumOf { it.lessonsTotal },
                lessonsKnown = parts.sumOf { it.lessonsKnown ?: 0L },
                skills = parts.flatMap { it.skills },
                cells = null,
                subject = null,
                state =
                    when {
                        parts.any { it.state == PathChapter.State.CURRENT } -> PathChapter.State.CURRENT
                        parts.all { it.state == PathChapter.State.DONE } -> PathChapter.State.DONE
                        else -> PathChapter.State.UPCOMING
                    },
            )
        }

@Composable
private fun StagesWeek(
    app: AppContainer,
    page: PlanPageState,
    links: PlanLinks,
    close: () -> Unit,
) {
    val state by app.home.learn.collectShown()
    val scope = rememberCoroutineScope()
    val week = (state.value as? LearnRead.Day)?.takeIf { it.learn.goal.id == page.goal.id }?.week
    val studied = remember(week) { week?.studiedWeek() }
    val title = studied?.let { daysThisWeek(it) } ?: stringResource(R.string.learn_week_title)
    TitledSheet(title, onDismiss = close) {
        when {
            week != null -> {
                LearnWeekSheet(week, app.recap.weeklyRecap[page.goal.id to week.today]) { links.open(AppRoute.Collection) }
            }

            state is LoadState.Failed || state is LoadState.Empty || state.value != null -> {
                LoadFailedMessage(onRetry = { scope.launch { app.home.learn.refresh() } })
            }

            else -> {
                PageLoading()
            }
        }
    }
}

@Composable
private fun PlanNotes(
    page: PlanPageState,
    links: PlanLinks,
    edits: PlanEdits,
    slot: SlotHost,
    slotState: SlotState,
    rebuild: RebuildNotice?,
) {
    val decisions =
        edits.outcomes.proposals.value
            .orEmpty()
    val proposals = (decisions.values.map { it.change } + page.plan.buddyProposals.orEmpty()).distinctBy { it.id }
    val testedOut =
        page.plan.changes
            .firstOrNull { it.kind == "testedOut" }
            ?.asPlanChange()
            ?.takeIf { it.canUndo || it.status == PlanChange.Status.UNDONE }
    val suggestion = hasSlotItem(page, edits, slot, slotState)
    val redos = !page.plan.pendingRedos.isNullOrEmpty()
    if (!page.isPaused && rebuild == null && proposals.isEmpty() && testedOut == null && !suggestion && !redos) return

    Column(Modifier.padding(vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        if (page.isPaused) {
            Text(
                stringResource(R.string.learn_paused_title),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        rebuild?.let { PlanRebuildNotice(it, edits.isPending(PlanPart.Rebuild), edits.retryRebuild, edits.createAccount) }
        proposals.forEach { proposal ->
            key(proposal.id) {
                val state = decisions[proposal.id]
                TutorPlanChange(
                    change = proposal,
                    deciding = state?.deciding == true,
                    failed = state?.failed == true,
                    repriced = state?.repriced == true,
                    live = true,
                    lessonId = null,
                    onDecide = { edits.decideProposal(proposal, it) },
                )
            }
        }
        if (testedOut != null) {
            key(testedOut.id) {
                val state = edits.changes[testedOut.id]
                TestedOutChangeCard(
                    change = testedOut,
                    undone = state?.undone == true,
                    saving = state?.undoing == true,
                    failed = state?.undoFailed == true,
                    refused = state?.undoRefused == true,
                    onUndo = { edits.undo(testedOut) },
                )
            }
        }

        if (suggestion) {
            val picks = page.plan.examChoices.associate { choice -> choice.group to rememberExamChoicePicks(choice) }
            PlanSuggestionSlot(page, edits, links, SuggestionLayout.Line, slot, slotState, picks)
        }
        if (redos) PendingRedoSection(page)
    }
}

@Composable
internal fun PlanEvents(
    viewModel: PlanViewModel,
    snackbars: AppSnackbars,
) {
    ActOn(viewModel.outcomes.saveFailed) { snackbars.show(R.string.plan_save_failed) }
}

/** What the learner studied and what they already knew, each of the same whole. */
internal data class StudyCounts(
    val studied: Long,
    val known: Long,
    val total: Long,
)

internal sealed interface Standing {
    /** [topics] is null until the exam's subjects load. */
    data class Preparation(
        val progress: GoalProgress,
        val topics: StudyCounts?,
    ) : Standing

    data class Progress(
        val progress: GoalProgress,
        val lessons: StudyCounts,
    ) : Standing {
        val done: Long get() = lessons.studied + lessons.known
        val share: Double get() = if (lessons.total > 0) min(1.0, done.toDouble() / lessons.total) else 0.0
    }

    data class Language(
        val progress: LanguageProgress,
    ) : Standing
}

internal fun standingOf(
    page: PlanPageState,
    progress: GoalProgress?,
    syllabus: PathSyllabus?,
): Standing? {
    val preparation = progress?.preparation ?: return null
    if (preparation.goalId != page.goal.id) return null
    if (page.isExam) return Standing.Preparation(progress, syllabus?.let { topicCounts(it, preparation) })
    val lessons = page.plan.numbers
    return Standing.Progress(progress, StudyCounts(lessons.studied, lessons.known, lessons.total))
}

/**
 * Main's `getPlanTopics`: the topics the exam's Plan counts. A plan that doesn't say which lessons teach them counts
 * the topics its preparation measured.
 */
private fun topicCounts(
    syllabus: PathSyllabus,
    preparation: GoalPreparation,
): StudyCounts {
    val coverage = preparation.components.coverage
    if (!syllabus.topicsMapped || syllabus.topicCount == 0L) return StudyCounts(coverage.studiedSkills, known = 0, coverage.totalSkills)
    return StudyCounts(
        studied = syllabus.subjects.sumOf { it.topicsStudied ?: 0 },
        known = syllabus.subjects.sumOf { it.topicsKnown ?: 0 },
        total = syllabus.topicCount,
    )
}

/** Main's `PlanExamOverBar`: Learn's answers after the exam's date, and a failed save in the shared toast. */
@Composable
private fun ExamOverBar(
    page: PlanPageState,
    edits: PlanEdits,
    archiving: Boolean,
    onArchive: () -> Unit,
) {
    BottomBar {
        ExamOverActions(
            goalTitle = page.goal.displayName,
            keeping = edits.isPending(PlanPart.FullCourse),
            archiving = archiving,
            onArchive = onArchive,
            onKeepStudying = { edits.change(PlanPart.FullCourse, listOf(PlanOp.FullCourse(true)), PlanAsker.SaysFailure) },
        )
    }
}

/** Main's `ResumeGoalBar`: a paused goal's Resume as the page's main action, and why it didn't save over it. */
@Composable
private fun ResumeGoalBar(
    goals: List<LearnerSummaryGoal>,
    onSwitchGoal: (LearnerSummaryGoal) -> Unit,
    busy: Boolean,
    failure: ResumeFailure?,
    noteRoom: BarNoteRoom,
    onResume: () -> Unit,
) {
    BottomBar(
        noteRoom = noteRoom,
        note =
            failure?.let {
                {
                    BarError(
                        stringResource(if (it == ResumeFailure.GoalLimit) R.string.plan_goal_limit_reached else R.string.plan_save_failed),
                    )
                }
            },
    ) {
        TaskActions { main ->
            if (failure == ResumeFailure.GoalLimit) {
                ActiveGoalsMenu(goals, onSwitchGoal, main)
            } else {
                Button(onClick = onResume, modifier = main, busy = busy) { Text(stringResource(R.string.plan_resume)) }
            }
        }
    }
}
