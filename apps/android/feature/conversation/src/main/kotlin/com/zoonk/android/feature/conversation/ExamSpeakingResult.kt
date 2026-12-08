package com.zoonk.android.feature.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.zoonk.android.R
import com.zoonk.android.data.ContentWritingWait
import com.zoonk.android.data.recode
import com.zoonk.android.feature.story.StoryOpening
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.Eyebrow
import com.zoonk.android.ui.components.ModalBottomSheet
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.TextButton
import com.zoonk.android.ui.components.WritingWait
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.theme.GeistMono
import com.zoonk.api.models.ExamSpeakingFeedback
import com.zoonk.api.models.ExamSpeakingFeedbackCriteriaInner
import com.zoonk.api.models.ExamSpeakingTask
import com.zoonk.api.models.LanguageConversation
import com.zoonk.api.models.LanguageConversationResultFeedback
import com.zoonk.api.models.LanguageSpeakingMockFeedback
import com.zoonk.api.models.SpeakingCriterion
import kotlinx.serialization.Serializable

/** What a result's last step offers besides Continue. */
internal class ResultActions(
    val onContinue: () -> Unit,
    val onClose: () -> Unit,
    /** Null where there's no other try to start (a mock's own task). */
    val tryAgain: TryAgain?,
    val nextTask: (() -> Unit)?,
)

internal class TryAgain(
    val onStart: () -> Unit,
    val starting: Boolean,
    val failed: Boolean,
    val writing: ContentWritingWait?,
)

/** Main's `TryCallAgain`: the next try is written when a call ends, so it usually opens at once. */
@Composable
private fun TryCallAgain(
    again: TryAgain,
    label: String,
    hint: String,
) {
    val writing = again.writing
    val running = writing?.generationId?.collectAsStateWithLifecycle()?.value
    if (writing != null && running != null) {
        WritingWait(writing, hint)
        return
    }
    TextButton(busy = again.starting, onClick = again.onStart, leadingIcon = { ButtonIcon(R.drawable.ic_refresh) }) { Text(label) }
    if (again.failed) {
        Text(
            stringResource(R.string.conversation_start_failed),
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodyMedium,
        )
    }
}

/** Main's `ExamSpeakingResult`: the estimate per official criterion, then what to work on first. */
@Composable
internal fun ExamSpeakingResult(
    conversation: LanguageConversation,
    task: ExamSpeakingTask,
    actions: ResultActions,
    ask: (@Composable () -> Unit)?,
    page: StoryOpening? = null,
) {
    val feedback = (conversation.result?.feedback as? LanguageConversationResultFeedback.ExamSpeakingFeedbackValue)?.value
    val language = conversation.targetLanguage
    val graded =
        feedback
            ?.let { found ->
                task.criteria.mapNotNull { c ->
                    found.criteria.firstOrNull { it.criterion == c.key }?.let {
                        c to
                            it
                    }
                }
            }.orEmpty()
    val focus = graded.firstOrNull { it.first.key == feedback?.focus }
    val workOnFirst = stringResource(R.string.conversation_work_on_first)
    val steps =
        buildList {
            if (feedback != null && graded.isNotEmpty()) {
                add(ResultStep(null) { CriteriaStep(conversation, task, feedback) })
                focus?.let { (criterion, grade) ->
                    add(
                        ResultStep(workOnFirst) {
                            FocusStep(criterionGloss(criterion.key, criterion.name), criterion.name, grade.evidence, grade.tip, language)
                        },
                    )
                }
            } else {
                add(ResultStep(null) { NoGradeStep(R.string.conversation_no_estimate_title) })
            }
        }
    val nextTask = actions.nextTask
    ResultSteps(
        steps = steps,
        page = page,
        onClose = actions.onClose,
        wayOn = stringResource(if (nextTask != null) R.string.conversation_next_task else R.string.steps_continue),
        onWayOn = nextTask ?: actions.onContinue,
        ask = ask,
    ) {
        actions.tryAgain?.let {
            TryCallAgain(it, stringResource(R.string.conversation_try_again), stringResource(R.string.speaking_opens_when_ready))
        }
        if (graded.isNotEmpty()) {
            EveryCriterion(
                graded.map { (criterion, grade) ->
                    CriterionDetail(
                        title =
                            standingText(grade.standing, task.level)?.let { standing ->
                                stringResource(
                                    R.string.conversation_criterion_line,
                                    criterionGloss(criterion.key, criterion.name),
                                    estimateText(grade.estimate),
                                    standing,
                                )
                            } ?: criterionGloss(criterion.key, criterion.name),
                        official = criterion.name,
                        evidence = grade.evidence,
                        tip = grade.tip,
                    )
                },
                language,
            )
        }
    }
}

@Composable
private fun CriteriaStep(
    conversation: LanguageConversation,
    task: ExamSpeakingTask,
    feedback: ExamSpeakingFeedback,
) {
    val language = conversation.targetLanguage
    val bands = task.criteria.map { it.levelBand }.toSet()
    val numbered = task.criteria.all { it.display == SpeakingCriterion.Display.BAND }
    val levelBand = bands.singleOrNull()
    val aboutSound = feedback.heard && task.criteria.any { it.sound }

    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Eyebrow(examTaskTitle(task))
        Text(
            taskActivity(task.task.activity, task.task.name),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineMedium,
        )
        if (numbered && levelBand != null && task.level != ExamSpeakingTask.Level.UNKNOWN_DEFAULT_OPEN_API) {
            Note(stringResource(R.string.conversation_level_line, levelBand.toString(), task.level.value))
        }
        if (!feedback.heard) Note(stringResource(R.string.conversation_typed_note))
        if (feedback.brief) Note(stringResource(R.string.conversation_brief_note))
    }
    Column {
        task.criteria.forEachIndexed { index, criterion ->
            if (index > 0) HorizontalDivider()
            val grade = feedback.criteria.firstOrNull { it.criterion == criterion.key }
            CriterionRow(criterion, grade, focus = criterion.key == feedback.focus, level = task.level, language = language)
        }
    }
    Note(stringResource(R.string.conversation_estimate))
}

@Composable
private fun CriterionRow(
    criterion: SpeakingCriterion,
    grade: ExamSpeakingFeedbackCriteriaInner?,
    focus: Boolean,
    level: ExamSpeakingTask.Level,
    language: String,
) {
    Row(
        Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            val gloss = criterionGloss(criterion.key, criterion.name)
            Text(gloss, style = MaterialTheme.typography.titleSmall)
            if (!criterion.name.equals(gloss, ignoreCase = true)) {
                Text(
                    inLanguage(criterion.name, language),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        if (grade == null) {
            Text(
                stringResource(R.string.conversation_not_rated),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
        } else {
            val standing = grade.standing
            Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(
                    estimateText(grade.estimate),
                    style = MaterialTheme.typography.titleSmall.copy(fontFamily = GeistMono),
                )
                standingText(standing, level)?.let { text ->
                    Text(
                        text,
                        color =
                            if (standing == ExamSpeakingFeedbackCriteriaInner.Standing.AT) {
                                MaterialTheme.colorScheme.tertiary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                        style = MaterialTheme.typography.bodySmall,
                    )
                }
                if (focus) Eyebrow(stringResource(R.string.conversation_focus))
            }
        }
    }
}

@Composable
private fun FocusStep(
    title: String,
    official: String?,
    evidence: String,
    tip: String,
    language: String,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Eyebrow(stringResource(R.string.conversation_work_on_first))
        Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
        official?.let {
            Text(inLanguage(it, language), color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
        }
        Text(evidence, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyLarge)
    }
    CallNote(tip, R.drawable.ic_lightbulb)
}

@Composable
private fun NoGradeStep(
    title: Int,
    text: Int? = null,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(stringResource(title), Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineMedium)
        text?.let { Note(stringResource(it)) }
    }
}

internal class CriterionDetail(
    val title: String,
    val official: String?,
    val evidence: String,
    val tip: String,
)

/** Main's "See every criterion" drawer, as a bottom sheet. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun EveryCriterion(
    details: List<CriterionDetail>,
    language: String,
) {
    var open by rememberSaveable { mutableStateOf(false) }
    OutlinedButton(onClick = { open = true }) { Text(stringResource(R.string.conversation_every_criterion)) }
    if (!open) return
    ModalBottomSheet(onDismissRequest = { open = false }) {
        Column(
            Modifier
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 24.dp)
                .padding(bottom = 24.dp)
                .navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Text(
                stringResource(R.string.conversation_by_criterion),
                Modifier.semantics { heading() },
                style = MaterialTheme.typography.titleLarge,
            )
            details.forEach { detail ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(detail.title, style = MaterialTheme.typography.titleSmall)
                    detail.official?.let {
                        Text(
                            inLanguage(it, language),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }
                    Text(detail.evidence, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
                    Text(detail.tip, style = MaterialTheme.typography.bodyMedium)
                }
            }
        }
    }
}

/** Both mocks' feedback, which differ only in their exam's criteria. */
@Serializable
private data class MockFeedback(
    val exam: String,
    val overall: MockBand,
    val focus: String,
    val criteria: List<MockCriterion>,
)

@Serializable
private data class MockBand(
    val bandLow: Double,
    val bandHigh: Double,
)

@Serializable
private data class MockCriterion(
    val criterion: String,
    val bandLow: Double,
    val bandHigh: Double,
    val evidence: String,
    val tip: String,
)

/** Core's `SPEAKING_MOCK_CRITERIA`: each mock's criteria in its exam's order. */
private val MOCK_CRITERIA =
    mapOf(
        "ielts" to listOf("fluencyCoherence", "lexicalResource", "grammar", "pronunciation"),
        "toefl" to listOf("repetition", "elaboration", "grammar", "vocabulary", "delivery"),
    )

private val MOCK_CRITERION_NAMES =
    mapOf(
        "delivery" to R.string.conversation_mock_delivery,
        "elaboration" to R.string.conversation_mock_elaboration,
        "fluencyCoherence" to R.string.conversation_mock_fluency_coherence,
        "grammar" to R.string.conversation_criterion_grammar,
        "lexicalResource" to R.string.conversation_criterion_vocabulary,
        "pronunciation" to R.string.conversation_criterion_pronunciation,
        "repetition" to R.string.conversation_mock_repetition,
        "vocabulary" to R.string.conversation_criterion_vocabulary,
    )

@Composable
private fun mockCriterionName(key: String) = MOCK_CRITERION_NAMES[key]?.let { stringResource(it) } ?: key

@Composable
private fun bandRange(
    low: Double,
    high: Double,
): String {
    val locale = currentLocale()

    fun band(value: Double) = String.format(locale, "%.1f", value)
    return if (low == high) band(low) else "${band(low)}–${band(high)}"
}

/** Main's `SpeakingMockResult`: the overall band, the band per criterion, then what to work on first. */
@Composable
internal fun SpeakingMockResult(
    conversation: LanguageConversation,
    actions: ResultActions,
    ask: (@Composable () -> Unit)?,
    page: StoryOpening? = null,
) {
    val feedback =
        when (val mock = (conversation.result?.feedback as? LanguageConversationResultFeedback.LanguageSpeakingMockFeedbackValue)?.value) {
            is LanguageSpeakingMockFeedback.LanguageSpeakingMockFeedbackUnknownValue -> null
            is LanguageSpeakingMockFeedback.LanguageIeltsSpeakingMockFeedbackValue -> mock.value.recode<_, MockFeedback>()
            is LanguageSpeakingMockFeedback.LanguageToeflSpeakingMockFeedbackValue -> mock.value.recode<_, MockFeedback>()
            null -> null
        }
    val focus = feedback?.criteria?.firstOrNull { it.criterion == feedback.focus }
    val title = conversationTitle(conversation)
    val byCriterion = stringResource(R.string.conversation_by_criterion)
    val workOnFirst = stringResource(R.string.conversation_work_on_first)
    val steps =
        buildList {
            if (feedback == null) {
                add(ResultStep(null) { NoGradeStep(R.string.conversation_no_score_title, R.string.conversation_no_score) })
                return@buildList
            }
            add(ResultStep(null) { BandStep(title, feedback) })
            if (feedback.criteria.isNotEmpty()) {
                add(ResultStep(byCriterion) { MockCriteriaStep(feedback) })
            }
            focus?.let {
                add(
                    ResultStep(
                        workOnFirst,
                    ) { FocusStep(mockCriterionName(it.criterion), null, it.evidence, it.tip, conversation.targetLanguage) },
                )
            }
        }
    ResultSteps(
        steps = steps,
        page = page,
        onClose = actions.onClose,
        wayOn = stringResource(R.string.steps_continue),
        onWayOn = actions.onContinue,
        ask = ask,
    ) {
        actions.tryAgain?.let {
            TryCallAgain(it, stringResource(R.string.conversation_try_another_mock), stringResource(R.string.speaking_mock_opens))
        }
        if (feedback != null && feedback.criteria.isNotEmpty()) {
            EveryCriterion(
                feedback.criteria.map { CriterionDetail(mockCriterionName(it.criterion), null, it.evidence, it.tip) },
                conversation.targetLanguage,
            )
        }
    }
}

/** The mock's estimated band under its name, read as one title, its scale and that it isn't an official score. */
@Composable
private fun BandStep(
    title: String,
    feedback: MockFeedback,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Column(Modifier.semantics(mergeDescendants = true) { heading() }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Eyebrow(title)
            Readout(bandRange(feedback.overall.bandLow, feedback.overall.bandHigh), style = MaterialTheme.typography.displaySmall)
        }
        Note(stringResource(if (feedback.exam == "toefl") R.string.conversation_mock_band_toefl else R.string.conversation_mock_band_ielts))
    }
    Note(stringResource(R.string.conversation_mock_estimate))
}

/** Main's mock `CriteriaStep`: each of the exam's criteria in its order, with its band or "Not rated". */
@Composable
private fun MockCriteriaStep(feedback: MockFeedback) {
    val rows = MOCK_CRITERIA[feedback.exam].orEmpty().map { key -> key to feedback.criteria.firstOrNull { it.criterion == key } }
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            stringResource(R.string.conversation_by_criterion),
            Modifier.semantics { heading() },
            style = MaterialTheme.typography.headlineMedium,
        )
        if (rows.any { it.second == null }) Note(stringResource(R.string.conversation_typed_note))
    }
    Column {
        rows.forEachIndexed { index, (key, graded) ->
            if (index > 0) HorizontalDivider()
            Row(
                Modifier.fillMaxWidth().padding(vertical = 10.dp).semantics(mergeDescendants = true) {},
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Row(
                    Modifier.weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(mockCriterionName(key), style = MaterialTheme.typography.titleSmall)
                    if (key == feedback.focus) Eyebrow(stringResource(R.string.conversation_focus))
                }
                if (graded == null) {
                    Text(
                        stringResource(R.string.conversation_not_rated),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                } else {
                    Text(
                        bandRange(graded.bandLow, graded.bandHigh),
                        style = MaterialTheme.typography.titleSmall.copy(fontFamily = GeistMono),
                    )
                }
            }
        }
    }
}

@Composable
private fun Note(text: String) {
    Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}
