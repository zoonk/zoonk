package com.zoonk.android.feature.people

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.LoadState
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.rows
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.CompanyMark
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.LoadFailedMessage
import com.zoonk.android.ui.components.Readout
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TitledSheet
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.ProfileBrand
import com.zoonk.api.models.ProfileSkill
import com.zoonk.api.models.ProjectPicture
import com.zoonk.api.models.PublicSkill
import kotlinx.coroutines.launch
import java.util.UUID

/** What someone can do. A check is a test they passed here, alone. */
internal fun LazyGridScope.skills(
    skills: List<ProfileSkill>,
    onOpen: (ProfileSkill) -> Unit,
) {
    val hasMarks = skills.any { it.test != null }
    rows(skills, key = { "skill-${it.id}" }) { skill ->
        val facts = skill.facts
        ListRow(
            headline = { Text(facts.shownName()) },
            onClick = { onOpen(skill) },
            // Where any has a check, every name starts at one edge.
            leading = if (hasMarks) ({ if (facts.test != null) DoneMark() }) else null,
            supporting = listRowDescription(facts.detail()),
            meta =
                if (skill.pictures.isEmpty() && skill.brands.isEmpty()) {
                    null
                } else {
                    { SkillWork(skill.pictures, skill.brands) }
                },
        )
    }
}

/** The work a skill shows in: projects by their pictures, then companies by their marks. */
@Composable
internal fun SkillWork(
    pictures: List<ProjectPicture>,
    brands: List<ProfileBrand>,
) = Row(
    Modifier.clearAndSetSemantics {},
    horizontalArrangement = Arrangement.spacedBy(6.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    val shown = pictures.take(MAX_WORK)
    shown.forEach { ProjectImage(it.imageUrl, Modifier.width(WORK_PICTURE).clip(RoundedCornerShape(ZoonkRadius.md))) }
    brands.take(MAX_WORK - shown.size).forEach { CompanyMark(it.mark, size = WORK_MARK) }
}

/** Main's `SkillSheet`: what's behind a skill, over the list it's on. [listed] is what the row already says while it's read. */
@Composable
internal fun SkillSheet(
    item: PersonItem,
    listed: SkillFacts?,
    app: AppContainer,
    navigator: AppNavigator,
    onDismiss: () -> Unit,
) {
    val resource = app.people.skill[item]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val sender = rememberGoalSender(app, navigator)
    val skill = state.value
    val facts = skill?.facts ?: listed
    val name = facts?.shownName().orEmpty()

    TitledSheet(
        name,
        onDismiss,
        line = facts?.line()?.ifEmpty { null },
        beside = if (facts?.test != null) ({ DoneMark() }) else null,
        footer =
            if (facts == null) {
                null
            } else {
                {
                    SheetFooter(failure = null) {
                        GoalErrorAlert(sender.error, navigator::open)
                        LearnThisButton(sender, stringResource(R.string.people_learn_skill, name), Modifier.fillMaxWidth())
                    }
                }
            },
    ) {
        when (val read = state) {
            is LoadState.Loaded -> {
                SkillBody(read.value) {
                    onDismiss()
                    navigator.open(AppRoute.PersonProject(item.username, it.toString()))
                }
            }

            is LoadState.Failed -> {
                LoadFailedMessage(onRetry = { scope.launch { resource.refresh() } }, inBar = false)
            }

            LoadState.Idle, LoadState.Loading, LoadState.Empty -> {
                Box(Modifier.fillMaxWidth().padding(vertical = 24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
            }
        }
    }
}

@Composable
private fun ColumnScope.SkillBody(
    skill: PublicSkill,
    onProject: (UUID) -> Unit,
) {
    skill.test?.questions?.let { TestFacts(it.toInt()) }
    val name = skill.facts.shownName()
    // A language's test covers its four skills, which the API leaves to each app's words.
    val covered = if (skill.topics.isEmpty() && skill.test != null && skill.targetLanguage != null) languageSkills() else skill.topics
    if (covered.any { !it.trim().equals(name.trim(), ignoreCase = true) }) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            SectionHeader(stringResource(R.string.people_covered))
            covered.forEach { Text(it, style = MaterialTheme.typography.bodyMedium) }
        }
    }
    if (skill.projects.isEmpty() && skill.roles.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        SectionHeader(stringResource(R.string.people_where, skill.person.name))
        skill.projects.chunked(2).forEach { pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEach { project ->
                    Column(
                        Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(ZoonkRadius.lg))
                            .clickable(role = Role.Button) { onProject(project.id) },
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        project.imageUrl?.let { ProjectImage(it, Modifier.clip(RoundedCornerShape(ZoonkRadius.lg))) }
                        Text(project.title, style = MaterialTheme.typography.titleSmall)
                    }
                }
                if (pair.size == 1) Spacer(Modifier.weight(1f))
            }
        }
        skill.roles.forEach { role ->
            Column {
                Text(role.title, style = MaterialTheme.typography.titleSmall)
                Text(role.placeName, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
            }
        }
    }
}

@Composable
private fun languageSkills(): List<String> =
    listOf(
        stringResource(R.string.language_skill_reading),
        stringResource(R.string.language_skill_listening),
        stringResource(R.string.language_skill_speaking),
        stringResource(R.string.language_skill_writing),
    )

/** What the test was: how much it asked, and that nothing helped. */
@Composable
private fun TestFacts(questions: Int) {
    val locale = currentLocale()
    Row(horizontalArrangement = Arrangement.spacedBy(48.dp)) {
        TestFact(formatNumber(questions.toDouble(), locale), pluralStringResource(R.plurals.people_questions, questions))
        TestFact(formatNumber(0.0, locale), stringResource(R.string.people_hints))
    }
}

@Composable
private fun TestFact(
    number: String,
    of: String,
) = Column(Modifier.semantics(mergeDescendants = true) {}) {
    Readout(number, style = MaterialTheme.typography.displaySmall)
    Text(of, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}

private const val MAX_WORK = 3
private val WORK_PICTURE = 48.dp
private val WORK_MARK = 32.dp
