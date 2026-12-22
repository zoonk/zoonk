package com.zoonk.android.feature.settings

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fitInside
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.WindowInsetsRulers
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.SavedStateHandle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.createSavedStateHandle
import androidx.lifecycle.serialization.saved
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.MutationResult
import com.zoonk.android.data.Visit
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.memory.MemoryChanges
import com.zoonk.android.feature.memory.MemoryFactRow
import com.zoonk.android.feature.memory.MemoryStore
import com.zoonk.android.feature.memory.MemorySwitch
import com.zoonk.android.feature.memory.MemoryViewModel
import com.zoonk.android.feature.missions.celebrate
import com.zoonk.android.feature.profile.ProfileDraft
import com.zoonk.android.feature.profile.ProfileQuestionBody
import com.zoonk.android.feature.profile.ProfileQuestionsStore
import com.zoonk.android.feature.profile.SayingsStore
import com.zoonk.android.feature.profile.profileQuestionDescription
import com.zoonk.android.feature.profile.profileQuestionTitle
import com.zoonk.android.feature.profile.splitProfileFavorites
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.ActOn
import com.zoonk.android.ui.VisitOf
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.MeterPart
import com.zoonk.android.ui.components.MeterParts
import com.zoonk.android.ui.components.NOTICE_PADDING
import com.zoonk.android.ui.components.NotFoundMessage
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.OutlinedCard
import com.zoonk.android.ui.components.PageHeader
import com.zoonk.android.ui.components.PageLoading
import com.zoonk.android.ui.components.PlaceMark
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.TextItemRow
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.scaffold.BeforeFold
import com.zoonk.android.ui.scaffold.BottomBar
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.rememberBarScrollState
import com.zoonk.api.models.LearnerSaying
import com.zoonk.api.models.Memory
import com.zoonk.api.models.MemoryCategory
import com.zoonk.api.models.MemoryFact
import com.zoonk.api.models.MemorySource
import com.zoonk.api.models.OnboardingMissions
import com.zoonk.api.models.ProfileQuestion
import com.zoonk.api.models.ProfileQuestionView
import com.zoonk.api.models.ProfileQuestions
import kotlinx.coroutines.launch
import java.text.NumberFormat

/** What the learner told us and what Zoonk remembers, by topic (main's `AboutYouScreen`). */
@Composable
fun AboutYouScreen(
    app: AppContainer,
    navigator: AppNavigator,
    questions: ProfileQuestionsStore = app.profileQuestions,
    memory: MemoryStore = app.memory,
    sayings: SayingsStore = app.sayings,
) {
    val view by questions.questions.collectShown()
    val remembered by memory.memory.collectShown()
    val written by sayings.sayings.collectShown()
    val notes = viewModel { MemoryViewModel(memory, createSavedStateHandle()) }
    val lines = viewModel { SayingsViewModel(sayings, createSavedStateHandle()) }
    val states = listOf(view, remembered, written)

    ProfilePage(navigator, stringResource(R.string.profile_questions_title)) {
        PageHeader(
            stringResource(R.string.profile_questions_title),
            stringResource(R.string.profile_questions_description),
            Modifier.padding(horizontal = LIST_ITEM_INSET),
        )
        val shown = view.value
        val kept = remembered.value
        val mine = written.value
        if (shown != null && kept != null && mine != null) {
            AboutYouRows(shown, kept, mine.sayings, notes, lines, navigator)
            MemoryChanges(app, notes, kept.facts)
            SayingChanges(app, lines)
        } else if (states.any { it is LoadState.Failed }) {
            LoadFailedMessage(onRetry = {
                app.scope.launch { questions.questions.refresh() }
                app.scope.launch { memory.memory.refresh() }
                app.scope.launch { sayings.sayings.refresh() }
            })
        } else {
            PageLoading()
        }
    }
}

@Composable
private fun AboutYouRows(
    view: ProfileQuestions,
    memory: Memory,
    sayings: List<LearnerSaying>,
    notes: MemoryViewModel,
    lines: SayingsViewModel,
    navigator: AppNavigator,
) {
    AnsweredTally(view, sayings, Modifier.padding(horizontal = LIST_ITEM_INSET))
    val unasked = findAboutYouNotes(memory.facts, view)
    AboutYouGroup.entries.forEach { group ->
        val asked = group.questions.mapNotNull { id -> view.questions.find { it.id == id } }
        val facts = unasked.filter { it.category in group.notes }
        if (asked.isEmpty() && facts.isEmpty()) return@forEach

        if (group == AboutYouGroup.Day && !memory.enabled) {
            OutlinedCard(Modifier.padding(horizontal = LIST_ITEM_INSET).fillMaxWidth()) {
                MemoryOffNotice(onTurnOn = { notes.setEnabled(true) })
            }
        }

        val askedRows: List<@Composable () -> Unit> =
            asked.map { question ->
                {
                    QuestionRow(question, editable = memory.enabled || question.id in EDITABLE_WITHOUT_MEMORY) {
                        navigator.open(AppRoute.ProfileQuestionEdit(question.id.value))
                    }
                }
            }
        val factRows: List<@Composable () -> Unit> =
            facts.map { fact ->
                {
                    key(fact.id) {
                        MemoryFactRow(
                            fact,
                            isUsed = memory.enabled,
                            onEdit = { notes.openEdit(fact.id) },
                            onDelete = { notes.deleteFact(fact.id) },
                        )
                    }
                }
            }
        Topic(
            group,
            if (group == AboutYouGroup.Learn) sayingRows(sayings, lines) + factRows + askedRows else askedRows + factRows,
        )
    }
    MemorySwitch(memory.enabled, notes::setEnabled)
}

@Composable
private fun Topic(
    group: AboutYouGroup,
    rows: List<@Composable () -> Unit>,
) {
    Column {
        SectionHeader(stringResource(group.title), Modifier.padding(horizontal = LIST_ITEM_INSET))
        rows.forEachIndexed { index, row ->
            if (index > 0) ListDivider()
            row()
        }
    }
}

/** What helps the learner learn: the row that adds a sentence, then the sentences they wrote. */
private fun sayingRows(
    sayings: List<LearnerSaying>,
    lines: SayingsViewModel,
): List<@Composable () -> Unit> {
    val add: @Composable () -> Unit = {
        val canAdd = sayings.size < MAX_SAYINGS
        QuestionLabelRow(
            ProfileQuestion.LEARNING_SUPPORT,
            quiet = sayings.isEmpty(),
            onClick = if (canAdd) ({ lines.edit(SayingEdit(id = null, text = "")) }) else null,
            trailing = if (canAdd) ({ ListRowPlus() }) else null,
        )
    }
    return listOf(add) +
        sayings.map { saying ->
            {
                key(saying.id) {
                    TextItemRow(
                        saying.text,
                        onEdit = { lines.edit(SayingEdit(saying.id.toString(), saying.text)) },
                        onDelete = { lines.remove(saying.id) },
                        enabled = !lines.saving,
                        leading = { PlaceMark(R.drawable.ic_chat_bubble) },
                    )
                }
            }
        }
}

/** Main's `QuestionRow`: the question's mark and name, and what's saved at its end, or a plus while it's open. */
@Composable
private fun QuestionRow(
    question: ProfileQuestionView,
    editable: Boolean,
    onClick: () -> Unit,
) {
    val summary = profileSummary(question)

    QuestionLabelRow(
        question.id,
        quiet = summary == null || !editable,
        onClick = onClick.takeIf { editable },
        stateDescription = if (summary == null) stringResource(R.string.profile_questions_not_answered) else null,
        meta =
            summary?.let {
                {
                    Text(
                        it,
                        Modifier.widthIn(max = SUMMARY_WIDTH),
                        style = MaterialTheme.typography.bodyMedium,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            },
        trailing = if (summary == null && editable) ({ ListRowPlus() }) else null,
    )
}

/** A question's mark and name, both [quiet] while it has no answer or can't change. */
@Composable
private fun QuestionLabelRow(
    question: ProfileQuestion,
    quiet: Boolean,
    onClick: (() -> Unit)?,
    stateDescription: String? = null,
    meta: (@Composable () -> Unit)? = null,
    trailing: (@Composable () -> Unit)? = null,
) {
    val faint = MaterialTheme.colorScheme.onSurfaceVariant.copy(alpha = FAINT)

    ListRow(
        headline = {
            Text(
                profileRowTitle(question),
                color = if (quiet) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
            )
        },
        onClick = onClick,
        stateDescription = stateDescription,
        leading = {
            questionMark(question)?.let { MarkIcon(it, tint = if (quiet) faint else MaterialTheme.colorScheme.onSurface) }
        },
        meta = meta,
        trailing = trailing,
    )
}

/** Main's `AnsweredTally`: how many questions have an answer, as a number over one cell per question. */
@Composable
private fun AnsweredTally(
    view: ProfileQuestions,
    sayings: List<LearnerSaying>,
    modifier: Modifier = Modifier,
) {
    val (answered, total) = countAboutYouAnswers(view, sayings)
    val shown = NumberFormat.getIntegerInstance(currentLocale())
    val ink = MaterialTheme.colorScheme.onSurface.copy(alpha = ANSWERED_ALPHA)

    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Readout(
            pluralStringResource(R.plurals.profile_questions_answered_of, total, shown.format(answered), shown.format(total)),
            shown.format(answered),
        )
        MeterParts(
            List(total) { index -> MeterPart(if (index < answered) MeterPart.Fill.Solid(ink) else MeterPart.Fill.Track) },
            Modifier.clearAndSetSemantics {},
        )
    }
}

/** How many of the listed questions have an answer, what helps them learn included (main's `countAboutYouAnswers`). */
internal fun countAboutYouAnswers(
    view: ProfileQuestions,
    sayings: List<LearnerSaying>,
): Pair<Int, Int> {
    val listed = AboutYouGroup.entries.flatMap { it.questions }.mapNotNull { id -> view.questions.find { it.id == id } }
    val answered = listed.count { it.status == ProfileQuestionView.Status.ANSWERED } + if (sayings.isEmpty()) 0 else 1
    return answered to listed.size + 1
}

/** The facts no question's row already shows: an answer is remembered too, and it's listed once (main's `findAboutYouNotes`). */
internal fun findAboutYouNotes(
    facts: List<MemoryFact>,
    view: ProfileQuestions,
): List<MemoryFact> =
    facts.filter { fact ->
        val source = fact.source?.takeIf { it.kind == MemorySource.Kind.PROFILE }
        val saved = source?.let { view.questions.find { question -> question.id.value == it.id } }?.saved
        saved == null || (saved.picks.isEmpty() && saved.studies.isEmpty() && saved.text.isEmpty())
    }

private fun questionMark(question: ProfileQuestion): Int? =
    when (question) {
        ProfileQuestion.UNKNOWN_DEFAULT_OPEN_API -> null
        ProfileQuestion.WORK -> R.drawable.ic_business_center
        ProfileQuestion.STUDIES -> R.drawable.ic_school
        ProfileQuestion.TOOLS -> R.drawable.ic_build
        ProfileQuestion.WATCH -> R.drawable.ic_tv
        ProfileQuestion.LISTEN -> R.drawable.ic_headphones
        ProfileQuestion.PLAY -> R.drawable.ic_sports_esports
        ProfileQuestion.READ -> R.drawable.ic_menu_book
        ProfileQuestion.ACTIVITIES -> R.drawable.ic_celebration
        ProfileQuestion.ADDRESS_FORM -> R.drawable.ic_person
        ProfileQuestion.CONDITIONS -> R.drawable.ic_cardiology
        ProfileQuestion.LEARNING_SUPPORT -> R.drawable.ic_lightbulb
    }

private const val FAINT = 0.6f
private const val ANSWERED_ALPHA = 0.6f
private val SUMMARY_WIDTH = 180.dp

private val EDITABLE_WITHOUT_MEMORY =
    setOf(ProfileQuestion.ADDRESS_FORM, ProfileQuestion.CONDITIONS, ProfileQuestion.LEARNING_SUPPORT)

/** The page's topics in its order: each one's questions, and the kinds of remembered [notes] listed with them. */
private enum class AboutYouGroup(
    @param:StringRes val title: Int,
    val questions: List<ProfileQuestion>,
    val notes: Set<MemoryCategory>,
) {
    Learn(
        R.string.settings_how_you_learn,
        listOf(ProfileQuestion.ADDRESS_FORM, ProfileQuestion.CONDITIONS),
        setOf(MemoryCategory.PREFERENCES, MemoryCategory.LEARNING),
    ),
    Day(
        R.string.profile_questions_your_day,
        listOf(ProfileQuestion.WORK, ProfileQuestion.STUDIES, ProfileQuestion.TOOLS),
        setOf(MemoryCategory.BACKGROUND, MemoryCategory.ROUTINE),
    ),
    Fun(
        R.string.profile_questions_for_fun,
        listOf(ProfileQuestion.WATCH, ProfileQuestion.LISTEN, ProfileQuestion.PLAY, ProfileQuestion.READ, ProfileQuestion.ACTIVITIES),
        emptySet(),
    ),
    More(
        R.string.profile_questions_more,
        emptyList(),
        setOf(MemoryCategory.GOALS, MemoryCategory.CONTEXT, MemoryCategory.UNKNOWN_DEFAULT_OPEN_API),
    ),
}

@Composable
private fun profileRowTitle(question: ProfileQuestion): String =
    when (question) {
        ProfileQuestion.UNKNOWN_DEFAULT_OPEN_API -> null
        ProfileQuestion.WORK -> R.string.profile_questions_row_work
        ProfileQuestion.TOOLS -> R.string.profile_questions_row_tools
        ProfileQuestion.STUDIES -> R.string.profile_questions_row_studies
        ProfileQuestion.WATCH -> R.string.profile_questions_row_watch
        ProfileQuestion.LISTEN -> R.string.profile_questions_row_listen
        ProfileQuestion.PLAY -> R.string.profile_questions_row_play
        ProfileQuestion.READ -> R.string.profile_questions_row_read
        ProfileQuestion.ACTIVITIES -> R.string.profile_questions_row_activities
        ProfileQuestion.CONDITIONS -> R.string.profile_questions_row_conditions
        ProfileQuestion.LEARNING_SUPPORT -> R.string.profile_questions_row_support
        ProfileQuestion.ADDRESS_FORM -> R.string.profile_questions_row_address
    }?.let { stringResource(it) }.orEmpty()

/**
 * What's saved, short (main's `useSavedSummary`): conditions only count and the address form only
 * says it's saved, so the list is safe on a shared screen. Null while nothing is saved and it wasn't declined.
 */
@Composable
private fun profileSummary(question: ProfileQuestionView): String? {
    val saved = question.saved
    if (saved.picks.isEmpty() && saved.studies.isEmpty() && saved.text.isEmpty()) {
        return if (question.status == ProfileQuestionView.Status.DECLINED) stringResource(R.string.profile_questions_not_shared) else null
    }
    val labels = question.options.associate { it.id to it.label }
    val picked = saved.picks.map { labels[it] ?: it }
    return when (question.id) {
        ProfileQuestion.CONDITIONS -> pluralStringResource(R.plurals.profile_questions_conditions_saved, saved.picks.size, saved.picks.size)
        ProfileQuestion.ADDRESS_FORM -> stringResource(R.string.profile_questions_saved)
        ProfileQuestion.WORK -> saved.text.ifBlank { picked.joinToString(", ") }
        ProfileQuestion.STUDIES -> saved.studies.joinToString(", ") { it.subject ?: labels[it.field] ?: it.field }
        ProfileQuestion.LEARNING_SUPPORT -> picked.joinToString(", ").ifBlank { saved.text }
        ProfileQuestion.TOOLS -> (picked + splitProfileFavorites(saved.text)).joinToString(", ")
        else -> factsLine(picked.joinToString(", "), saved.text)
    }
}

@Composable
fun ProfileQuestionScreen(
    id: String,
    app: AppContainer,
    navigator: AppNavigator,
    store: ProfileQuestionsStore = app.profileQuestions,
    fromToday: Boolean = false,
) {
    val state by store.questions.collectShown()
    val fresh =
        store.questions.freshState
            .collectAsStateWithLifecycle()
            .value
    val editorState =
        when {
            state !is LoadState.Loaded -> state
            fresh is LoadState.Failed -> LoadState.Failed(fresh.error)
            fresh !is LoadState.Loaded -> LoadState.Loading
            else -> state
        }
    val loaded = (editorState as? LoadState.Loaded)?.value
    val question = loaded?.questions?.find { it.id.value == id }
    val editor = viewModel(key = id) { ProfileQuestionViewModel(store, question, createSavedStateHandle()) }
    VisitOf(editor.visit)
    ActOn(editor.answered) {
        navigator.back()
        navigator.celebrate(it.missions)
    }
    val memoryEnabled = loaded?.memoryEnabled == true
    val canEdit = memoryEnabled || question?.id in EDITABLE_WITHOUT_MEMORY
    ProfilePage(
        navigator,
        stringResource(R.string.profile_questions_title),
        bar =
            if (question != null) {
                {
                    if (editor.failed) {
                        Text(
                            stringResource(R.string.onboarding_save_failed),
                            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                            color = MaterialTheme.colorScheme.error,
                        )
                    }
                    TaskActions { main ->
                        if (fromToday) {
                            // As in the setup, Skip is the answer that declines.
                            TextButton(
                                onClick = { editor.skip(question.id) },
                                busy = editor.saving && editor.skipping,
                                enabled = !editor.saving && editor.source == question,
                            ) { Text(stringResource(R.string.onboarding_skip)) }
                        }
                        Button(
                            onClick = { editor.save(question.id) },
                            busy = editor.saving && !editor.skipping,
                            enabled =
                                canEdit && editor.canSave() && !editor.saving &&
                                    editor.source == question,
                            modifier = main,
                        ) {
                            Text(stringResource(R.string.settings_save))
                        }
                    }
                }
            } else {
                null
            },
    ) {
        when {
            question != null -> {
                LaunchedEffect(question) { editor.read(question) }
                PageHeader(
                    profileQuestionTitle(question.id),
                    profileQuestionDescription(question.id, inSettings = true),
                    Modifier.padding(horizontal = LIST_ITEM_INSET),
                )
                Column(Modifier.padding(horizontal = LIST_ITEM_INSET), verticalArrangement = Arrangement.spacedBy(24.dp)) {
                    if (!canEdit) {
                        MemoryOffNotice(onTurnOn = { app.scope.launch { app.memory.setEnabled(true) } })
                    }
                    key(editor.source) {
                        ProfileQuestionBody(
                            question,
                            editor.draft,
                            editor::change,
                            enabled = canEdit && !editor.saving && editor.source == question,
                            declineAsSkip = fromToday,
                        )
                    }
                }
            }

            loaded != null -> {
                NotFoundMessage(onGoHome = { navigator.showRoot(com.zoonk.android.navigation.AppTab.Today) })
            }

            editorState is LoadState.Failed -> {
                LoadFailedMessage(onRetry = { app.scope.launch { store.questions.refresh() } })
            }

            else -> {
                PageLoading()
            }
        }
    }
}

@Composable
private fun MemoryOffNotice(onTurnOn: () -> Unit) {
    Column(Modifier.padding(NOTICE_PADDING), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.profile_questions_memory_off),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedButton(
            onClick = onTurnOn,
            size = ButtonSize.Small,
        ) { Text(stringResource(R.string.profile_questions_turn_on_memory)) }
    }
}

internal class ProfileQuestionViewModel(
    private val store: ProfileQuestionsStore,
    question: ProfileQuestionView?,
    handle: SavedStateHandle,
) : ViewModel() {
    private var saved by handle.saved<ProfileDraft?> { null }
    var draft by mutableStateOf(saved ?: question?.let(ProfileDraft::from) ?: ProfileDraft())
        private set
    var source by mutableStateOf(question)
        private set
    private var edited = saved != null
    var saving by mutableStateOf(false)
        private set

    /** The save on its way is Skip's. */
    var skipping by mutableStateOf(false)
        private set

    /** Declines the question, so Today doesn't ask it again. */
    fun skip(question: ProfileQuestion) {
        if (saving || source?.id != question) return
        send(ProfileDraft(declined = true), question, skip = true)
    }

    /** This visit to the question: what its save leads to shows only on it. */
    val visit = Visit()

    /** The answer saved: the page goes back, with a mission it finished played over where it went. */
    val answered = visit.outcome<Answered>()

    private val failure = visit.outcome<Unit>()

    /** The answer didn't save, on this visit. */
    val failed get() = failure.value != null

    fun read(question: ProfileQuestionView) {
        if (!edited) draft = ProfileDraft.from(question)
        source = question
    }

    fun change(value: ProfileDraft) {
        edited = true
        draft = value
        if (source?.id != ProfileQuestion.CONDITIONS) saved = value
    }

    fun canSave(): Boolean {
        val question = source ?: return false
        val sent = draft.submitted(question)
        if (!sent.empty(question.id)) return sent.valid(question.id)
        return question.status == ProfileQuestionView.Status.ANSWERED ||
            (sent.declined && (question.id == ProfileQuestion.WORK || question.id == ProfileQuestion.ADDRESS_FORM))
    }

    fun save(question: ProfileQuestion) {
        val source = source
        if (saving || source?.id != question || !canSave()) return
        val submitted = draft.submitted(source)
        val answer = if (submitted.empty(question)) submitted.copy(declined = true) else submitted
        send(answer, question, skip = false)
    }

    private fun send(
        answer: ProfileDraft,
        question: ProfileQuestion,
        skip: Boolean,
    ) {
        saving = true
        skipping = skip
        failure.clear()
        val started = visit.number
        viewModelScope.launch {
            when (val result = store.answer(answer.input(question))) {
                is MutationResult.Done -> answered.send(started, Answered(result.value.onboardingMissions))
                MutationResult.Obsolete -> Unit
                is MutationResult.Failed -> failure.send(started, Unit)
            }
            saving = false
        }
    }
}

@Composable
internal fun ProfilePage(
    navigator: AppNavigator,
    title: String,
    bar: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable () -> Unit,
) {
    PageScaffold(onBack = { navigator.back() }, title = { Text(title) }, columnWidth = SETTINGS_COLUMN_WIDTH) { padding ->
        BeforeFold {
            Column(
                it
                    .fillMaxSize()
                    .padding(padding)
                    .consumeWindowInsets(padding)
                    // Above the keyboard by where the page sits, over the tab bar it covers; the bar then adds no keyboard room again.
                    .fitInside(WindowInsetsRulers.Ime.current)
                    .consumeWindowInsets(WindowInsets.ime),
            ) {
                Box(
                    Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .verticalScroll(rememberBarScrollState()),
                    contentAlignment = Alignment.TopCenter,
                ) {
                    Column(
                        Modifier.settingsColumn(),
                        verticalArrangement = Arrangement.spacedBy(24.dp),
                    ) {
                        content()
                    }
                }
                if (bar != null) {
                    BottomBar(columnWidth = PAGE_WIDTH, content = bar)
                }
            }
        }
    }
}

private val PAGE_WIDTH = 640.dp

/** An About-you answer saved, with the missions it finished. */
internal class Answered(
    val missions: OnboardingMissions?,
)
