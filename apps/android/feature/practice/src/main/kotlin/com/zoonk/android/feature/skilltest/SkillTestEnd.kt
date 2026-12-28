package com.zoonk.android.feature.skilltest

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.SessionState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.people.PageChange
import com.zoonk.android.feature.people.PageOutcome
import com.zoonk.android.feature.people.PersonPhoto
import com.zoonk.android.feature.story.LocalStoryHost
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PersonTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.DateLeaf
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.Stage
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.StepTitle
import com.zoonk.android.ui.components.TaskActionBar
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.DateStyle
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.factsLine
import com.zoonk.android.ui.format.formatDate
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.languageName
import com.zoonk.android.ui.scaffold.TaskScaffold
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.PageVisibilityInput
import com.zoonk.api.models.SkillTest
import com.zoonk.api.models.SkillTestResult
import com.zoonk.api.models.SkillTestTarget
import com.zoonk.api.models.SkillTestTopic
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID
import kotlin.time.Instant
import kotlin.time.toJavaInstant

internal fun Instant.localDay(): LocalDate = toJavaInstant().atZone(ZoneId.systemDefault()).toLocalDate()

@Composable
internal fun SkillTestEnd(
    sitting: SkillTest,
    result: SkillTestResult,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val testedAt = result.testedAt
    if (testedAt != null) {
        Passed(sitting, result.skillId, testedAt.localDay(), app, navigator)
    } else {
        NotYet(sitting, result, app, navigator)
    }
}

@Composable
private fun Passed(
    sitting: SkillTest,
    skillId: UUID?,
    testedOn: LocalDate,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val scope = rememberCoroutineScope()
    var isSaving by remember { mutableStateOf(false) }
    var hasFailed by remember { mutableStateOf(false) }
    val session by app.sessions.state.collectAsStateWithLifecycle()
    val name =
        (session as? SessionState.SignedIn)
            ?.account
            ?.user
            ?.name
            .orEmpty()
    val page by app.ownPage.page.collectShown()

    // Their page takes the check in place of the words they had typed for it.
    val show: () -> Unit = {
        isSaving = true
        hasFailed = false
        scope.launch {
            val shown =
                skillId?.let {
                    app.ownPage.change(
                        PageChange.Visibility(
                            PageVisibilityInput(
                                id = it,
                                isShown = true,
                                section = PageVisibilityInput.Section.SKILLS,
                                replacesId = sitting.profileSkillId,
                            ),
                        ),
                    )
                }
            isSaving = false
            if (shown == PageOutcome.Saved) navigator.open(AppRoute.Person(tab = PersonTab.Skills)) else hasFailed = true
        }
    }

    PlaysDone()
    TaskScaffold(
        onClose = navigator::closeTask,
        note =
            if (hasFailed) {
                {
                    Text(
                        stringResource(R.string.skilltest_not_saved),
                        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                        color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            } else {
                null
            },
        bottomBar = {
            TaskActionBar {
                TaskActions { width ->
                    OutlinedButton(onClick = navigator::closeTask, enabled = !isSaving) { Text(stringResource(R.string.skilltest_not_now)) }
                    Button(onClick = show, modifier = width, busy = isSaving) { Text(stringResource(R.string.skilltest_show)) }
                }
            }
        },
    ) { padding ->
        Stage(Modifier.padding(padding)) {
            StageObject {
                TestedCard(name, page.value?.photoUrl, skillTestName(sitting.target, sitting.title), testedOn)
            }
            StageTitle(stringResource(R.string.skilltest_passed))
        }
    }
}

/** Main's done sound, once, when the result is news. */
@Composable
private fun PlaysDone() {
    val view = LocalView.current
    val isNews = celebrates()
    val host = LocalStoryHost.current
    val soundsOn = host.soundsOn()
    var hasPlayed by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (!isNews || hasPlayed) return@LaunchedEffect
        hasPlayed = true
        host.sounds?.play(SoundCue.Done, view, silent = !soundsOn)
    }
}

@Composable
private fun TestedCard(
    person: String,
    photo: String?,
    test: SkillTestName,
    testedOn: LocalDate,
) = Surface(
    Modifier.widthIn(max = 416.dp).fillMaxWidth(),
    shape = RoundedCornerShape(ZoonkRadius.xl),
    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
) {
    Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(24.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
            PersonPhoto(person, photo, 28.dp)
            Text(person, style = MaterialTheme.typography.titleSmall)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier.size(56.dp * glyphScale()).background(MaterialTheme.colorScheme.tertiary, CircleShape),
                contentAlignment = Alignment.Center,
            ) { MarkIcon(R.drawable.ic_check, size = 28.dp, tint = MaterialTheme.colorScheme.onTertiary) }
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(test.title, style = MaterialTheme.typography.titleLarge)
                Text(
                    listOf(
                        test.level,
                        stringResource(R.string.people_tested),
                        formatDate(testedOn, currentLocale(), DateStyle.MonthShort),
                    ).filter { it.isNotEmpty() }.factsLine(),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
        }
    }
}

/** What's left to learn, each a way in, and the day the next try opens. Never a mark. */
@Composable
private fun NotYet(
    sitting: SkillTest,
    result: SkillTestResult,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val sender = viewModel(key = "skill-test-learn") { GoalSenderViewModel(app.onboarding, app.analytics) }
    SentGoalOpens(sender, rememberTextFieldState(), navigator)
    val summary by app.learnerSummary.summary.collectShown()
    val locale = currentLocale()
    val subject =
        when (val target = sitting.target) {
            is SkillTestTarget.SkillTestTargetLanguageLevelValue -> languageName(target.value.targetLanguage, locale)
            else -> sitting.title.orEmpty()
        }
    val goal = stringResource(R.string.people_learn_skill, subject)
    val first = result.topics.firstNotNullOfOrNull { it.lessonId }
    val learn: () -> Unit = {
        when {
            first != null -> navigator.open(AppRoute.Lesson(first.toString()))
            result.goalId != null && result.goalId == summary.value?.activeGoalId -> navigator.showRoot(AppTab.Today)
            else -> sender.send(goal, locale.language)
        }
    }
    // A skill newer than the build has no name here, and is counted all the same.
    val skills = result.skills.map { languageSkillName(it) }
    val count = result.topics.size + skills.size

    StillPage(
        navigator::closeTask,
        bottomBar = {
            TaskActions { width ->
                Button(
                    onClick = learn,
                    modifier = width,
                    busy = sender.isSending,
                ) { Text(stringResource(R.string.skilltest_start_learning)) }
            }
        },
    ) {
        Column(Modifier.semantics(mergeDescendants = true) { heading() }) {
            Readout(formatNumber(count.toDouble(), locale), style = bigNumber())
            StepTitle(
                pluralStringResource(
                    if (result.topics.isNotEmpty()) R.plurals.skilltest_topics_to_go else R.plurals.skilltest_skills_to_go,
                    count,
                ),
            )
        }
        Column(Modifier.bleed(LIST_ITEM_INSET)) {
            result.topics.forEachIndexed { index, topic ->
                if (index > 0) ListDivider()
                TopicRow(topic, navigator::open)
            }
            skills.filterNotNull().forEachIndexed { index, name ->
                if (index > 0) ListDivider()
                ListRow(headline = { Text(name) }, headlineStyle = MaterialTheme.typography.titleMedium)
            }
        }
        result.retryAt?.let {
            DayRow(
                it.localDay(),
                stringResource(R.string.skilltest_next_try),
                stringResource(R.string.skilltest_new_questions),
            )
        }
    }
}

@Composable
private fun TopicRow(
    topic: SkillTestTopic,
    navigate: (AppRoute) -> Unit,
) {
    val count = topic.lessonCount.toInt()
    ListRow(
        headline = { Text(topic.name) },
        onClick = topic.lessonId?.let { { navigate(AppRoute.Lesson(it.toString())) } },
        headlineStyle = MaterialTheme.typography.titleMedium,
        meta =
            if (count > 0) {
                { Text(pluralStringResource(R.plurals.skilltest_lessons, count, count), style = MaterialTheme.typography.bodyMedium) }
            } else {
                null
            },
    )
}

@Composable
private fun languageSkillName(skill: SkillTestResult.Skills): String? =
    when (skill) {
        SkillTestResult.Skills.READING -> stringResource(R.string.language_skill_reading)
        SkillTestResult.Skills.LISTENING -> stringResource(R.string.language_skill_listening)
        SkillTestResult.Skills.SPEAKING -> stringResource(R.string.language_skill_speaking)
        SkillTestResult.Skills.WRITING -> stringResource(R.string.language_skill_writing)
        SkillTestResult.Skills.UNKNOWN_DEFAULT_OPEN_API -> null
    }

@Composable
internal fun DayRow(
    day: LocalDate,
    title: String,
    detail: String? = null,
) = Row(horizontalArrangement = Arrangement.spacedBy(16.dp), verticalAlignment = Alignment.CenterVertically) {
    DateLeaf(day)
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        detail?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium) }
    }
}
