package com.zoonk.android.feature.plan

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.AppSnackbars
import com.zoonk.android.app.LocalNavigationSuiteType
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.ceremonies.CertificateCeremony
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
import com.zoonk.android.feature.mock.MockScheduleSheet
import com.zoonk.android.feature.speaking.speakingMockStart
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.SuggestionLayout
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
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
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanChange
import com.zoonk.api.models.Syllabus
import java.util.UUID

class PlanLinks(
    private val navigator: AppNavigator,
    private val page: PlanPageState,
    private val openFarTopic: ((FarTopic) -> Unit)? = null,
    /** "Write" where the estimate waits on the written part. */
    val writeNow: WriteNow? = null,
    val scheduleMock: ((String) -> Unit)? = null,
    private val leaving: () -> Unit = {},
) {
    val hasExam: Boolean get() = page.isExam
    val hasMindMaps: Boolean get() = page.summary.places.mindMaps
    val hasCompletedLessons: Boolean get() = page.summary.places.completedLessons
    val hasSavedLessons: Boolean get() = page.summary.places.savedLessons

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

    fun exam() = open(AppRoute.Exam)

    fun mindMaps() = open(AppRoute.MindMaps())

    fun completedLessons() = open(AppRoute.CompletedLessons)

    fun savedLessons() = open(AppRoute.SavedLessons)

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
            scheduleMock?.let { show ->
                { id ->
                    close()
                    show(id)
                }
            },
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
                syllabus.value,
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
    val pending by viewModel.pending.collectAsStateWithLifecycle()
    val asked by viewModel.asked.collectAsStateWithLifecycle()
    val failed = viewModel.failed
    val latest by viewModel.latest.collectAsStateWithLifecycle()
    val changes by viewModel.changes.collectAsStateWithLifecycle()
    val sheetAnswers by viewModel.sheetAnswers.collectAsStateWithLifecycle()
    val timeToCover by viewModel.timeToCover.collectAsStateWithLifecycle()
    val basesAdvice by viewModel.basesAdvice.collectAsStateWithLifecycle()
    val preview by viewModel.preview.collectAsStateWithLifecycle()
    val slotPreview by viewModel.slotPreview.collectAsStateWithLifecycle()
    val nextLevel = viewModel.nextLevel
    val end =
        if (page.plan.end != null || page.isExam) {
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
    ActOn(claim.opened, openCertificates)
    val focusTest = page.plan.focusTest
    var editing by rememberSaveable { mutableStateOf(focus == ADJUST || focus == ADJUST_TIME || focus == ADJUST_CHOICES) }
    var editingAt by rememberSaveable {
        mutableStateOf(
            when (focus) {
                ADJUST_TIME -> PlanSection.Time
                ADJUST_CHOICES -> PlanSection.Choices
                else -> null
            },
        )
    }
    var choosingFocus by rememberSaveable { mutableStateOf(focus == CHOOSE_FOCUS) }
    var studyingEverything by rememberSaveable { mutableStateOf(focus == STUDY_EVERYTHING && fullCourse(page) != null) }
    var scheduleId by rememberSaveable(page.goal.id) { mutableStateOf<String?>(null) }
    scheduleId?.let { id ->
        MockScheduleSheet(app.mockSchedule, UUID.fromString(id), navigator) { scheduleId = null }
    }
    val links = PlanLinks(navigator, page, farTopics::open, rememberWriteNow(app, page.goal.id, navigator), { scheduleId = it })
    val edits =
        PlanEdits(
            pending = pending,
            asked = asked,
            failed = failed,
            latest = latest,
            changes = changes,
            change = viewModel::change,
            undo = viewModel::undo,
            setRegion = viewModel::setRegion,
            setContentCountry = viewModel::setContentCountry,
            retryCountryRebuild = viewModel::retryCountryRebuild,
            timeToCover = timeToCover,
            findTimeToCover = viewModel::findTimeToCover,
            chooseFocus = { choosingFocus = true },
            studyEverything = { studyingEverything = true },
            chooseExamOption = viewModel::chooseExamOption,
            chooseTools = viewModel::chooseTools,
            setupLessons = viewModel.setupLessons,
            preview = viewModel::preview,
            basesAdvice = basesAdvice,
            askBasesAdvice = viewModel::askBasesAdvice,
            sheetAnswers = sheetAnswers,
            outcomes = viewModel.outcomes,
        )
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
                    { PlanPlacementTestRow(test) { links.placementTest(test.opensLevelTest) } }
                },
        structure = syllabus.value?.takeIf { it.hasSubjectPages },
        links = links,
        resume =
            if (page.isPaused) {
                resumeOf(
                    app.plans.resumeChangesPlan[page.goal.id]
                        .collectShown()
                        .value,
                )
            } else {
                Resume.Plain
            },
        isSaving = isSaving,
        onSetStatus = viewModel::setStatus,
        resumeFailure = viewModel.resumeFailure,
        rename = GoalRename(renameDialog, viewModel::openRename, viewModel::closeRename, viewModel::rename),
        report = report,
        onAdjust = { section ->
            viewModel.forgetLatest()
            editingAt = section
            editing = true
        },
        edits = edits,
        slot =
            SlotHost(
                preview = slotPreview,
                requestPreview = { viewModel.requestSlotPreview(page.plan, it) },
                clearPreview = viewModel::clearSlotPreview,
                addFitOffer = { viewModel.addFitOffer(page.plan, it) },
                addExtraOffer = { viewModel.addExtraOffer(page.plan, it) },
                next = end?.next,
                nextLevel = nextLevel,
                onContinue = viewModel::continueAtNextLevel,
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

    if (claim.awarded.isNotEmpty()) {
        CertificateCeremony(app, claim.awarded, claim::closeMoment, onSeePlus = { navigator.open(AppRoute.Subscription) }, app.timeSource)
    }

    if (editing) {
        PlanEditor(
            page = page,
            edits = edits,
            section = editingAt,
            onDismiss = { editing = false },
        )
    }

    if (choosingFocus) {
        ChooseFocusSheet(
            page = page,
            edits = edits,
            onFocusTest = {
                choosingFocus = false
                editing = false
                links.focusTest()
            },
            onDismiss = { choosingFocus = false },
        )
    }

    FarTopicSheet(farTopics, navigator) { links.chapter(it.toString()) }

    if (studyingEverything) {
        StudyEverythingSheet(
            page = page,
            edits = edits,
            preview = preview,
            onPreview = { viewModel.requestPreview(page.plan, it) },
            onDismiss = { studyingEverything = false },
        )
    }
}

/** Main's `?focus=` arrivals, as Today's and the tutor's links open the Plan. */
private const val ADJUST = "adjust"

/** The plan reveal's Add time: Android's reveal can't open the editor itself. */
const val ADJUST_TIME = "time"

/** The plan reveal's Change beside the exam option the plan follows: Android's reveal can't open the editor itself. */
const val ADJUST_CHOICES = "choices"
private const val CHOOSE_FOCUS = "choose"
private const val STUDY_EVERYTHING = "everything"

/** Whether resuming asks first, which waits for the preview of what resuming changes; a failed preview asks. */
internal enum class Resume { Plain, Confirm, Pending }

private fun resumeOf(state: LoadState<Boolean>): Resume =
    when (state) {
        is LoadState.Loaded -> if (state.value) Resume.Confirm else Resume.Plain
        is LoadState.Failed -> Resume.Confirm
        LoadState.Empty -> Resume.Plain
        LoadState.Idle, LoadState.Loading -> Resume.Pending
    }

@Composable
internal fun PlanContent(
    page: PlanPageState,
    standing: Standing?,
    structure: Syllabus?,
    links: PlanLinks,
    resume: Resume,
    isSaving: Boolean,
    onSetStatus: (LearnerSummaryGoal.Status) -> Unit,
    resumeFailure: ResumeFailure? = null,
    rename: GoalRename? = null,
    report: FeedbackSheet? = null,
    onAdjust: ((PlanSection?) -> Unit)? = null,
    edits: PlanEdits = PlanEdits(),
    slot: SlotHost = SlotHost(),
    slotState: SlotState = remember { SlotState() },
    alphabet: (@Composable () -> Unit)? = null,
    focusTest: (@Composable () -> Unit)? = null,
    countryRebuild: CountryRebuild? = null,
) {
    val adjust = onAdjust?.let { { it(null) } }
    // The app's page margin, which its bottom bar keeps too, so the bar's buttons line up with the page.
    val margin = pageMargin()
    val numbers = @Composable { variant: NumberVariant -> PlanNumbers(page, standing, variant, links, onAdjust = adjust) }
    val suggestion =
        @Composable { layout: SuggestionLayout ->
            PlanSuggestionSlot(
                page = page,
                edits = edits,
                links = links,
                onAdjust = { onAdjust?.invoke(it) },
                layout = layout,
                host = slot,
                state = slotState,
            )
        }

    val hasSuggestion = hasSlotItem(page, edits, slot, slotState)
    val examOver = page.isExam && page.plan.status?.pace is Pace.PastDate
    // The drawer lists them where there's one, as main's sidebar does from `lg`.
    val withoutDrawer = LocalNavigationSuiteType.current != NavigationSuiteType.NavigationDrawer
    val completedLessonsRow = links.hasCompletedLessons && withoutDrawer
    val savedLessonsRow = links.hasSavedLessons && withoutDrawer
    val mindMapsRow = links.hasMindMaps && withoutDrawer
    var pathOpen by rememberSaveable { mutableStateOf(false) }
    val list = rememberLazyListState()
    val main =
        @Composable { asideBeside: Boolean ->
            val noteRoom = rememberBarNoteRoom(list)
            Column(Modifier.fillMaxSize()) {
                BoxWithConstraints(Modifier.weight(1f)) {
                    // Main's: a paused plan has no place in time until the learner resumes, and a one-phase plan has no phone bar.
                    val roadmap = !page.isPaused && roadmapLayout(page.plan.roadmapPhases.size, maxWidth - margin * 2) != null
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
                                resume = resume,
                                isSaving = isSaving,
                                onSetStatus = onSetStatus,
                                rename = rename,
                                report = report,
                                onAdjust = adjust,
                                examInMenu = asideBeside,
                            )
                        }
                        countryRebuild?.let { rebuild ->
                            item(key = "country-rebuild", contentType = "notice") {
                                CountryRebuildNotice(rebuild, edits.isPending(PlanPart.CountryRebuild), edits.retryCountryRebuild)
                            }
                        }
                        val testedOut = page.plan.changes.firstOrNull { it.kind == "testedOut" }
                        if (testedOut != null && (testedOut.canUndo || testedOut.status == PlanChange.Status.UNDONE)) {
                            item(key = testedOut.id, contentType = "tested-out-change") {
                                val state = edits.changes[testedOut.id]
                                TestedOutChangeCard(
                                    change = testedOut,
                                    dateKind = page.dateKind,
                                    undone = state?.undone == true,
                                    saving = state?.undoing == true,
                                    failed = state?.undoFailed == true,
                                    onUndo = { edits.undo(testedOut) },
                                )
                            }
                        }
                        if (roadmap) {
                            item(key = "roadmap", contentType = "roadmap") {
                                PlanRoadmap(page, links, onOpenPath = if (structure != null) ({ pathOpen = true }) else null)
                            }
                        }
                        // The exam-over question sits in the page's pane with its answers, the page's bar, never across panes.
                        if (asideBeside && examOver && hasSuggestion) {
                            item(key = "suggestion", contentType = "suggestion") { suggestion(SuggestionLayout.Panel) }
                        }
                        if (!asideBeside) {
                            item(key = "numbers", contentType = "numbers") { numbers(NumberVariant.Tiles) }
                            if (hasSuggestion) item(key = "suggestion", contentType = "suggestion") { suggestion(SuggestionLayout.Line) }
                        }
                        if (structure != null) {
                            // Main's order: above the subjects, not among them, since neither is a subject with a preparation.
                            item(key = "places", contentType = "places") {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    focusTest?.invoke()
                                    // Unpicked choices are the suggestion's; beside the aside, its properties name the pick.
                                    if (!asideBeside) {
                                        PlanChoiceLines(
                                            choices = page.plan.examChoices,
                                            onChange = { onAdjust?.invoke(PlanSection.Choices) },
                                        )
                                    }
                                }
                            }
                            if (!page.plan.pendingRedos.isNullOrEmpty()) {
                                item(key = "lesson-redos", contentType = "lesson-redos") { PendingRedoSection(page) }
                            }
                            item(key = "structure", contentType = "structure") {
                                PlanSyllabusSection(structure, onOpenSubject = links::subject, modifier = Modifier.bleed(LIST_ITEM_INSET))
                            }
                        } else {
                            if (!page.plan.pendingRedos.isNullOrEmpty()) {
                                item(key = "lesson-redos", contentType = "lesson-redos") { PendingRedoSection(page) }
                            }
                            item(key = "path", contentType = "path") {
                                PathSection(page, links, alphabet = alphabet, course = page.libraryCourse, test = focusTest)
                            }
                        }
                        item(key = "more", contentType = "more") {
                            MoreSection(
                                links,
                                savedLessons = savedLessonsRow,
                                completedLessons = completedLessonsRow,
                                mindMaps = mindMapsRow,
                                exam = !asideBeside,
                            )
                        }
                        barNoteInPage(noteRoom)
                    }
                }
                if (page.isPaused) {
                    ResumeGoalBar(enabled = resume != Resume.Pending, busy = isSaving, failure = resumeFailure, noteRoom = noteRoom) {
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
                    numbers(NumberVariant.Stats)
                    if (!examOver) suggestion(SuggestionLayout.Panel)
                    PlanProperties(page, links, onOpen = onAdjust)
                }
            }
        },
        mainPane = main,
    )

    if (pathOpen) PathSheet(page, links.closing { pathOpen = false }, onDismiss = { pathOpen = false })
}

/** Main's phases sheet: with subjects on the page, the compact roadmap opens the path here. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PathSheet(
    page: PlanPageState,
    links: PlanLinks,
    onDismiss: () -> Unit,
) {
    val title = stringResource(R.string.plan_your_path)
    ModalBottomSheet(onDismissRequest = onDismiss, modifier = Modifier.semantics { paneTitle = title }) {
        PathSection(
            page,
            links,
            Modifier.verticalScroll(rememberScrollState()).padding(start = SHEET_MARGIN, end = SHEET_MARGIN, bottom = 32.dp),
            brief = true,
        )
    }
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
    syllabus: Syllabus?,
): Standing? {
    val preparation = progress?.preparation ?: return null
    if (preparation.goalId != page.goal.id) return null
    if (page.isExam) return Standing.Preparation(progress)
    val lessons = syllabus?.lessons
    return Standing.Progress(progress, lessons?.done ?: 0, lessons?.known ?: 0, lessons?.total ?: 0)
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
            onKeepStudying = { edits.change(PlanPart.FullCourse, STUDY_AFTER_EXAM, PlanAsker.SaysFailure) },
        )
    }
}

private val STUDY_AFTER_EXAM = listOf(PlanOp.FullCourse(true))

/** Main's `ResumeGoalBar`: a paused goal's Resume as the page's main action, and why it didn't save over it. */
@Composable
private fun ResumeGoalBar(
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
            Button(onClick = onResume, modifier = main, enabled = enabled, busy = busy) { Text(stringResource(R.string.plan_resume)) }
        }
    }
}
