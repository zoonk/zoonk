package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.app.shell.rememberGoalSelection
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.conversation.CallStarter
import com.zoonk.android.feature.conversation.OpenStartedCall
import com.zoonk.android.feature.feedback.FeedbackSheet
import com.zoonk.android.feature.feedback.FeedbackTarget
import com.zoonk.android.feature.feedback.rememberReportProblem
import com.zoonk.android.feature.goalcontent.PlanSyllabusSection
import com.zoonk.android.feature.goalcontent.WriteNow
import com.zoonk.android.feature.goalcontent.hasSubjectPages
import com.zoonk.android.feature.goalcontent.rememberWriteNow
import com.zoonk.android.feature.language.AlphabetRow
import com.zoonk.android.feature.language.alphabetSkip
import com.zoonk.android.feature.speaking.speakingMockStart
import com.zoonk.android.feature.tutor.TutorPlanChange
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.OpeningDay
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.rememberOpeningDay
import com.zoonk.android.ui.scaffold.BarError
import com.zoonk.android.ui.scaffold.BarNoteRoom
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.PageWithSupportingPane
import com.zoonk.android.ui.scaffold.barNoteInPage
import com.zoonk.android.ui.scaffold.barNoteViewport
import com.zoonk.android.ui.scaffold.pageMargin
import com.zoonk.android.ui.scaffold.rememberBarNoteRoom
import com.zoonk.api.models.FeedbackSubmissionContext
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LanguageProgress
import com.zoonk.api.models.LearnerSummaryGoal
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanChange
import kotlin.time.toJavaInstant

class PlanLinks(
    private val navigator: AppNavigator,
    private val page: PlanPageState,
    private val openFarTopic: ((FarTopic) -> Unit)? = null,
    /** "Write" where the estimate waits on the written part. */
    val writeNow: WriteNow? = null,
    private val leaving: () -> Unit = {},
) {
    val hasExam: Boolean get() = page.isExam
    val hasMindMaps: Boolean get() = page.summary.places.mindMaps
    val hasLessons: Boolean get() = page.summary.places.lessons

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

    fun challenge(planItemId: String) = open(AppRoute.Challenge(planItemId))

    /** A unit's call held by a study day: its setup, in that day's session. */
    fun call(
        blockId: String,
        sessionId: String,
    ) = open(AppRoute.Checkpoint(blockId, sessionId))

    fun subscribe() = open(AppRoute.Subscription)

    fun exam() = open(AppRoute.Exam())

    fun logbook() = open(AppRoute.Logbook)

    fun course(courseId: String) = open(AppRoute.CatalogCourse(courseId))

    fun buddy() = open(AppRoute.Buddy())

    fun subject(key: String) = open(AppRoute.Subject(key))

    fun today() = open(AppRoute.Today)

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
    val isLanguage = page.goal.kind == LearnerSummaryGoal.Kind.LANGUAGE
    val standing =
        if (isLanguage) {
            app.languageProgress.progress[page.goal.id]
                .collectShown()
                .value.value
                ?.let { Standing.Language(it, app.conversations) }
        } else {
            standingOf(
                page,
                app.plans.progress[page.goal.id]
                    .collectShown()
                    .value.value,
            )
        }
    val alphabet =
        if (isLanguage) {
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
    val openCertificates = { codes: List<String> ->
        navigator.open(codes.singleOrNull()?.let { AppRoute.Certificate(it) } ?: AppRoute.Certificates)
    }
    VisitOf(claim.visit)
    val skip = if (isLanguage) alphabetSkip(page.goal.id, app.alphabet) else null
    skip?.let { VisitOf(it.visit) }
    (standing as? Standing.Language)?.takeIf { it.progress.speakingMock != null }?.let { language ->
        OpenStartedCall(
            speakingMockStart(language.progress.goal.id, language.startCall),
        ) { navigator.open(AppRoute.Conversation(it.toString())) }
    }
    ActOn(claim.opened, navigator::open)
    val focusTest = page.plan.focusTest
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
    // Kept above the page's frames, so the sheet stays on top when turning the phone swaps them.
    var pickingExamDate by rememberSaveable(page.goal.id) { mutableStateOf(false) }
    val links = PlanLinks(navigator, page, farTopics::open, rememberWriteNow(app, page.goal.id, navigator))
    val edits = planEdits(viewModel) { choosingFocus = true }
    val report =
        rememberReportProblem(
            app,
            FeedbackTarget(screen = "plan", contentKind = FeedbackSubmissionContext.ContentKind.PLAN, contentId = page.plan.planId),
        )

    val countryRebuild = rememberCountryRebuild(page.goal, app)

    PlanContent(
        page = page,
        countryRebuild = countryRebuild,
        standing = standing,
        alphabet = alphabet?.let { shown -> skip?.let { { AlphabetRow(shown, page.goal.id, it, navigator::open) } } },
        focusTest =
            focusTest?.let { { PlanFocusTestRow(it, links::focusTest) } }
                ?: page.plan.placementTest?.takeIf { it.isShown() }?.let { test ->
                    { PlanPlacementTestRow(test, page.goal.targetLanguage) { links.placementTest(test.opensLevelTest) } }
                },
        structure = syllabus.value?.takeIf { it.hasSubjectPages },
        resume = Resume.Plain,
        links = links,
        isSaving = isSaving,
        onSetStatus = viewModel::setStatus,
        resumeFailure = viewModel.resumeFailure,
        onSwitchGoal = rememberGoalSelection(app),
        rename = GoalRename(renameDialog, viewModel::openRename, viewModel::closeRename, viewModel::rename),
        report = report,
        onAdjust =
            if (hasPlanChoices(editorPage)) {
                { section ->
                    viewModel.forgetLatest()
                    editingAt = section
                    editing = true
                }
            } else {
                null
            },
        onExamDate = { pickingExamDate = true },
        edits = edits,
        slot =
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
                            openCertificates(certificates.earned.map { it.code })
                        }
                    }
                },
            ),
        slotState = viewModel.slotState,
    )

    if (editing) {
        PlanEditor(
            page = editorPage,
            edits = edits,
            section = editingAt,
            onDismiss = { editing = false },
        )
    }

    page.plan.examDate?.takeIf { pickingExamDate }?.let { examDate ->
        ExamDateSheet(
            examDate,
            onPick = { date ->
                pickingExamDate = false
                edits.change(PlanPart.Date, listOf(PlanOp.TargetDate(date)), PlanAsker.SaysFailure)
            },
            onDismiss = { pickingExamDate = false },
        )
    }

    PlanEditSheets(
        editorPage,
        edits,
        choosingFocus = choosingFocus,
        closeFocus = {
            choosingFocus = false
            if (focus == CHOOSE_FOCUS) navigator.open(AppRoute.Plan())
        },
        onFocusTest = {
            editing = false
            links.focusTest()
        },
    )

    FarTopicSheet(farTopics, navigator) { links.chapter(it.toString()) }
}

/** Main's `?focus=` arrivals, as Today's and the tutor's links open the Plan. */
private const val ADJUST = "adjust"

private const val ADJUST_CHOICES = "choices"
private const val ADJUST_AUDIENCE = "audience"
private const val CHOOSE_FOCUS = "choose"

/** Whether resuming asks first, which waits for the preview of what resuming changes; a failed preview asks. */
internal enum class Resume { Plain, Confirm, Pending }

@Composable
internal fun PlanContent(
    page: PlanPageState,
    standing: Standing?,
    structure: PathSyllabus?,
    links: PlanLinks,
    resume: Resume,
    isSaving: Boolean,
    onSetStatus: (LearnerSummaryGoal.Status) -> Unit,
    resumeFailure: ResumeFailure? = null,
    onSwitchGoal: (LearnerSummaryGoal) -> Unit = {},
    rename: GoalRename? = null,
    report: FeedbackSheet? = null,
    onAdjust: ((PlanSection?) -> Unit)? = null,
    onExamDate: (() -> Unit)? = null,
    edits: PlanEdits = PlanEdits(),
    slot: SlotHost = SlotHost(),
    slotState: SlotState = remember { SlotState() },
    alphabet: (@Composable () -> Unit)? = null,
    focusTest: (@Composable () -> Unit)? = null,
    countryRebuild: CountryRebuild? = null,
) {
    // A finished plan has nothing left to adjust: its offer is what comes next.
    val adjusts = onAdjust?.takeIf { page.plan.state != Plan.State.FINISHED }
    val adjust = adjusts?.let { { it(null) } }
    val adjustAudience = adjusts?.let { { it(PlanSection.Audience) } }
    // The app's page margin, which its bottom bar keeps too, so the bar's buttons line up with the page.
    val margin = pageMargin()
    val suggestion =
        @Composable { layout: SuggestionLayout ->
            PlanSuggestionSlot(
                page = page,
                edits = edits,
                links = links,
                layout = layout,
                host = slot,
                state = slotState,
            )
        }

    val hasSuggestion = hasSlotItem(page, edits, slot, slotState)
    val exam = page.plan.examDate
    val examOver =
        page.isExam && page.plan.state == null && page.plan.keepsStudying != true &&
            (exam?.over == true || rememberOpeningDay(exam?.overAt?.toJavaInstant()) == OpeningDay.Open)
    // The drawer lists them where there's one, as main's sidebar does from `lg`.
    val withoutDrawer = LocalNavigationSuiteType.current != NavigationSuiteType.NavigationDrawer
    val lessonsRow = links.hasLessons && withoutDrawer
    val mindMapsRow = links.hasMindMaps && withoutDrawer
    val list = rememberLazyListState()
    val main =
        @Composable { asideBeside: Boolean ->
            val noteRoom = rememberBarNoteRoom(list)
            Column(Modifier.fillMaxSize()) {
                Box(Modifier.weight(1f)) {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize().barNoteViewport(noteRoom),
                        state = list,
                        contentPadding = PaddingValues(start = margin, end = margin, top = 8.dp, bottom = 32.dp + noteRoom.height),
                        verticalArrangement = Arrangement.spacedBy(24.dp),
                    ) {
                        item(key = "header", contentType = "header") {
                            PlanHeader(
                                page = page,
                                links = links,
                                resume = if (resumeFailure == ResumeFailure.GoalLimit) Resume.Pending else resume,
                                isSaving = isSaving,
                                onSetStatus = onSetStatus,
                                rename = rename,
                                report = report,
                                onAdjust = adjust,
                                examInMenu = asideBeside && !withoutDrawer,
                            )
                        }
                        countryRebuild?.let { rebuild ->
                            item(key = "country-rebuild", contentType = "notice") {
                                CountryRebuildNotice(rebuild, edits.isPending(PlanPart.CountryRebuild), edits.retryCountryRebuild)
                            }
                        }
                        val decisions =
                            edits.outcomes.proposals.value
                                .orEmpty()
                        val answers = decisions.values.map { it.change }
                        (answers + page.plan.buddyProposals.orEmpty()).distinctBy { it.id }.forEach { proposal ->
                            item(key = proposal.id, contentType = "buddy-proposal") {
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
                        val testedOut =
                            page.plan.changes
                                .firstOrNull { it.kind == "testedOut" }
                                ?.asPlanChange()
                        if (testedOut != null && (testedOut.canUndo || testedOut.status == PlanChange.Status.UNDONE)) {
                            item(key = testedOut.id, contentType = "tested-out-change") {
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
                        // The exam-over question sits in the page's pane with its answers, the page's bar, never across panes.
                        if (asideBeside && examOver && hasSuggestion) {
                            item(key = "suggestion", contentType = "suggestion") { suggestion(SuggestionLayout.Panel) }
                        }
                        if (!asideBeside) {
                            item(key = "summary", contentType = "summary") {
                                PlanSummary(
                                    page,
                                    standing,
                                    links,
                                    onAudience = adjustAudience,
                                    onExamDate = onExamDate,
                                    suggestion = if (hasSuggestion) ({ suggestion(SuggestionLayout.Line) }) else null,
                                )
                            }
                        }
                        if (!page.plan.pendingRedos.isNullOrEmpty()) {
                            item(key = "lesson-redos", contentType = "lesson-redos") { PendingRedoSection(page) }
                        }
                        page.plan.productCourses.orEmpty().filter { it.chapters.isNotEmpty() }.forEach { product ->
                            item(key = "product-${product.courseId}", contentType = "product") { ProductCourseSection(product, links) }
                        }
                        if (structure != null) {
                            item(key = "structure", contentType = "structure") {
                                PlanSyllabusSection(
                                    structure,
                                    onOpenSubject = links::subject,
                                    choices = page.plan.examChoices,
                                    modifier = Modifier.bleed(LIST_ITEM_INSET),
                                )
                            }
                        } else {
                            item(key = "path", contentType = "path") {
                                PathSection(page, links, alphabet = alphabet, course = page.libraryCourse)
                            }
                        }
                        if (!asideBeside) {
                            item(key = "more", contentType = "more") {
                                MoreSection(
                                    links::open,
                                    lessons = lessonsRow,
                                    mindMaps = mindMapsRow,
                                    exam = withoutDrawer && links.hasExam,
                                    tests = focusTest,
                                )
                            }
                        }
                        barNoteInPage(noteRoom)
                    }
                }
                if (page.isPaused) {
                    ResumeGoalBar(
                        goals = page.summary.goals,
                        onSwitchGoal = onSwitchGoal,
                        enabled = resume != Resume.Pending,
                        busy = isSaving,
                        failure = resumeFailure,
                        noteRoom = noteRoom,
                    ) {
                        onSetStatus(LearnerSummaryGoal.Status.ACTIVE)
                    }
                } else if (examOver) {
                    ExamOverBar(page, edits, archiving = isSaving, onArchive = { onSetStatus(LearnerSummaryGoal.Status.ARCHIVED) })
                }
            }
        }

    PageWithSupportingPane(
        panesTouch = true,
        supportingPane = {
            Row {
                VerticalDivider()
                Column(
                    modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(margin),
                    verticalArrangement = Arrangement.spacedBy(32.dp),
                ) {
                    PlanSummary(
                        page,
                        standing,
                        links,
                        onAudience = adjustAudience,
                        onExamDate = onExamDate,
                        suggestion = if (!examOver) ({ suggestion(SuggestionLayout.Panel) }) else null,
                    )
                    MoreSection(
                        links::open,
                        lessons = lessonsRow,
                        mindMaps = mindMapsRow,
                        exam = withoutDrawer && links.hasExam,
                        tests = focusTest,
                    )
                }
            }
        },
        mainPane = main,
    )
}

@Composable
internal fun PlanEvents(
    viewModel: PlanViewModel,
    snackbars: AppSnackbars,
) {
    ActOn(viewModel.outcomes.saveFailed) { snackbars.show(R.string.plan_save_failed) }
}

internal sealed interface Standing {
    data class Preparation(
        val progress: GoalProgress,
    ) : Standing

    data class Progress(
        val progress: GoalProgress,
        val done: Long,
        val known: Long,
        val total: Long,
    ) : Standing

    data class Language(
        val progress: LanguageProgress,
        val startCall: CallStarter,
    ) : Standing
}

internal fun standingOf(
    page: PlanPageState,
    progress: GoalProgress?,
): Standing? {
    val preparation = progress?.preparation ?: return null
    if (preparation.goalId != page.goal.id) return null
    if (page.isExam) return Standing.Preparation(progress)
    val lessons = page.plan.numbers
    return Standing.Progress(progress, lessons.studied, lessons.known, lessons.total)
}

/** Main's `PlanExamOverBar`: Today's answers after the exam's date, and a failed save in the shared toast. */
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
            onKeepStudying = { edits.change(PlanPart.FullCourse, keepStudying(true), PlanAsker.SaysFailure) },
        )
    }
}

@Composable
fun ActiveGoalsMenu(
    goals: List<LearnerSummaryGoal>,
    onSwitchGoal: (LearnerSummaryGoal) -> Unit,
    modifier: Modifier = Modifier,
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    Box {
        Button(onClick = { expanded = true }, modifier = modifier) { Text(stringResource(R.string.goal_switcher_your_goals)) }
        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
            goals.filter { it.status == LearnerSummaryGoal.Status.ACTIVE && it.kind != LearnerSummaryGoal.Kind.EXPLAIN }.forEach { goal ->
                DropdownMenuItem(
                    text = { Text(goal.displayName) },
                    onClick = {
                        expanded = false
                        onSwitchGoal(goal)
                    },
                )
            }
        }
    }
}

/** Main's `ResumeGoalBar`: a paused goal's Resume as the page's main action, and why it didn't save over it. */
@Composable
private fun ResumeGoalBar(
    goals: List<LearnerSummaryGoal>,
    onSwitchGoal: (LearnerSummaryGoal) -> Unit,
    enabled: Boolean,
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
                Button(onClick = onResume, modifier = main, enabled = enabled, busy = busy) { Text(stringResource(R.string.plan_resume)) }
            }
        }
    }
}
