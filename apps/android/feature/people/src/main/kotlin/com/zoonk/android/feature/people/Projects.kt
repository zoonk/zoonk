package com.zoonk.android.feature.people

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.error
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import coil3.compose.AsyncImage
import com.zoonk.android.R
import com.zoonk.android.app.AppContainer
import com.zoonk.android.app.openWebPage
import com.zoonk.android.data.collectShown
import com.zoonk.android.feature.brands.CARDS_FROM
import com.zoonk.android.feature.brands.FACT_ROOM
import com.zoonk.android.feature.brands.FacingLists
import com.zoonk.android.feature.brands.VerifiedMark
import com.zoonk.android.feature.brands.opens
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.feature.onboarding.start.GoalErrorAlert
import com.zoonk.android.feature.onboarding.start.GoalSenderViewModel
import com.zoonk.android.feature.onboarding.start.SentGoalOpens
import com.zoonk.android.feature.social.linkName
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.navigation.AppTab
import com.zoonk.android.navigation.PersonTab
import com.zoonk.android.ui.components.Button
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.LinkLabel
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.ReadingText
import com.zoonk.android.ui.components.SectionHeader
import com.zoonk.android.ui.components.TaskActions
import com.zoonk.android.ui.components.WholeWordsText
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.scaffold.PageScaffold
import com.zoonk.android.ui.scaffold.ResourceScaffold
import com.zoonk.android.ui.scaffold.pageTitle
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.android.ui.theme.zoonkType
import com.zoonk.api.models.OwnProject
import com.zoonk.api.models.PersonSummary
import com.zoonk.api.models.ProfileProject
import kotlinx.coroutines.launch
import java.util.UUID

/** Something somebody made, wherever a page lists them. */
internal data class ShownProject(
    val id: UUID,
    val title: String,
    val line: String?,
    val imageUrl: String?,
    val isShown: Boolean = true,
)

internal fun ProfileProject.shown() = ShownProject(id, title, line, imageUrl)

internal fun OwnProject.shown() = ShownProject(id, title, line, imageUrl, isShown)

/** Main's grid: two side by side from a small tablet's page, three on a wide window's. */
internal fun projectColumns(width: Dp): Int =
    when {
        width < CARDS_FROM -> 1
        width < 1000.dp -> 2
        else -> 3
    }

internal fun LazyGridScope.projects(
    projects: List<ShownProject>,
    across: Int,
    /** At the end of its title, outside what a tap opens: a switch on the learner's own. */
    end: (@Composable (ShownProject) -> Unit)? = null,
    onOpen: (ShownProject) -> Unit,
) = itemsIndexed(projects, key = { _, project -> "project-${project.id}" }, contentType = { _, _ -> "project" }) { index, project ->
    ProjectTile(project, Modifier.padding(top = if (index < across) 16.dp else 20.dp), end?.let { { it(project) } }) { onOpen(project) }
}

/** What somebody made: its title and one line, under its picture when it has one. */
@Composable
private fun ProjectTile(
    project: ShownProject,
    modifier: Modifier,
    end: (@Composable () -> Unit)?,
    onOpen: () -> Unit,
) = Column(modifier.opens(onOpen), verticalArrangement = Arrangement.spacedBy(12.dp)) {
    project.imageUrl?.let {
        ProjectImage(it, Modifier.clip(RoundedCornerShape(ZoonkRadius.xl)).alpha(if (project.isShown) 1f else HIDDEN_ALPHA))
    }
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                project.title,
                color = if (project.isShown) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold),
            )
            project.line?.let { Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.zoonkType.compact) }
        }
        end?.invoke()
    }
}

/** A project's picture, whole in main's 3:2 frame. The pictures on a page are public, so their request carries no session. */
@Composable
internal fun ProjectImage(
    url: Any?,
    modifier: Modifier = Modifier,
) = AsyncImage(
    model = url,
    contentDescription = null,
    modifier = modifier.aspectRatio(PICTURE_SHAPE).background(MaterialTheme.colorScheme.surfaceContainerHigh),
    contentScale = ContentScale.Crop,
)

/** Something somebody else made, with whose it is and the way to learn to do the same. */
@Composable
internal fun PersonProjectScreen(
    item: PersonItem,
    canBlock: Boolean,
    app: AppContainer,
    navigator: AppNavigator,
) {
    val resource = app.people.project[item]
    val state by resource.collectShown()
    val scope = rememberCoroutineScope()
    val sender = rememberGoalSender(app, navigator)

    ResourceScaffold(
        state,
        onBack = { navigator.back() },
        onRetry = { scope.launch { resource.refresh() } },
        onGoHome = { navigator.showRoot(AppTab.Learn) },
    ) { project ->
        val line = project.line
        val goal =
            if (line == null) {
                stringResource(R.string.people_learn_project, project.title)
            } else {
                stringResource(R.string.people_learn_project_line, project.title, line)
            }
        ProjectPage(
            ProjectDetails(
                project.title,
                project.about ?: line,
                project.imageUrl,
                project.link?.url,
                project.skills.map { it.id to it.facts },
            ),
            onBack = { navigator.back() },
            onSkill = { navigator.open(AppRoute.Person(item.username, PersonTab.Skills, skillId = it.toString())) },
            actions = { PersonMenu(PersonTarget(item.username, project.title, item.id), canBlock = false, ties = null, app) },
            bottomBar = {
                GoalErrorAlert(sender.error, navigator::open)
                TaskActions { main -> LearnThisButton(sender, goal, main) }
            },
            by = { MadeBy(project.person) { navigator.open(AppRoute.Person(item.username)) } },
        )
    }
}

internal class ProjectDetails(
    val title: String,
    val words: String?,
    val imageUrl: String?,
    val link: String?,
    val skills: List<Pair<UUID, SkillFacts>>,
)

/** Main's `ProjectDetails`: its picture, what it was, what it took and whose it is. Where there's room, the words face the picture. */
@Composable
internal fun ProjectPage(
    project: ProjectDetails,
    onBack: () -> Unit,
    onSkill: (UUID) -> Unit,
    actions: @Composable RowScope.() -> Unit,
    bottomBar: (@Composable ColumnScope.() -> Unit)? = null,
    note: (@Composable () -> Unit)? = null,
    by: (@Composable () -> Unit)? = null,
) = PageScaffold(
    onBack = onBack,
    title = { Text(project.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    actions = actions,
    bottomBar = bottomBar,
) { padding ->
    FacingLists(
        Modifier.padding(padding).consumeWindowInsets(padding),
        columns = { width -> if (project.imageUrl != null && width >= PICTURE_BESIDE) 2 else 1 },
        top = {
            note?.let { wide(key = "note") { it() } }
            project.imageUrl?.let { url ->
                item(key = "picture") {
                    ProjectImage(url, Modifier.widthIn(max = PICTURE_WIDTH).fillMaxWidth().clip(RoundedCornerShape(ZoonkRadius.xl)))
                }
            }
        },
    ) {
        item(key = "words") { ProjectWords(project, onSkill, by) }
    }
}

@Composable
private fun ProjectWords(
    project: ProjectDetails,
    onSkill: (UUID) -> Unit,
    by: (@Composable () -> Unit)?,
) {
    val context = LocalContext.current
    Column(
        Modifier.padding(top = if (project.imageUrl == null) 0.dp else 20.dp).widthIn(max = FORM_WIDTH),
        verticalArrangement = Arrangement.spacedBy(28.dp),
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            WholeWordsText(project.title, MaterialTheme.typography.headlineMedium, Modifier.pageTitle())
            project.words?.let { ReadingText(it, style = MaterialTheme.typography.bodyLarge) }
            project.link?.let { url ->
                Row(
                    Modifier
                        .clip(RoundedCornerShape(ZoonkRadius.sm))
                        .clickable(role = Role.Button) { openWebPage(context, url) }
                        .padding(vertical = FACT_ROOM),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    LinkLabel(linkName(url), style = MaterialTheme.typography.titleSmall)
                    MarkIcon(R.drawable.ic_open_in_new, size = 16.dp)
                }
            }
        }
        if (project.skills.isNotEmpty()) {
            Column {
                SectionHeader(stringResource(R.string.people_skills_in_it))
                Column(Modifier.bleed(LIST_ITEM_INSET)) {
                    project.skills.forEachIndexed { index, (id, facts) ->
                        if (index > 0) ListDivider()
                        ListRow(headline = { Text(facts.shownName()) }, onClick = { onSkill(id) })
                    }
                }
            }
        }
        by?.invoke()
    }
}

@Composable
private fun MadeBy(
    person: PersonSummary,
    onOpen: () -> Unit,
) = Row(
    Modifier.opens(onOpen),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    PersonPhoto(person.name, person.photoUrl, companyMarkSize(36.dp))
    Column {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(person.name, Modifier.weight(1f, fill = false), style = MaterialTheme.typography.titleSmall)
            if (person.isVerified) VerifiedMark()
        }
        person.now?.let { Text(it.title, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall) }
    }
}

/** Starts a goal from what somebody did, the way a typed one starts. */
@Composable
internal fun LearnThisButton(
    sender: GoalSenderViewModel,
    goal: String,
    modifier: Modifier = Modifier,
    /** Under the sheet's main action. */
    isQuiet: Boolean = false,
) {
    val language = currentLocale().language
    val send = { sender.send(goal, language) }
    val words: @Composable RowScope.() -> Unit = { Text(stringResource(R.string.people_learn_this)) }
    if (isQuiet) {
        OutlinedButton(onClick = send, modifier = modifier, busy = sender.isSending, size = ButtonSize.Large, content = words)
    } else {
        Button(onClick = send, modifier = modifier, busy = sender.isSending, content = words)
    }
}

/** The words go at the tap, and goal setup opens on them; a refusal says why over the button. */
@Composable
internal fun rememberGoalSender(
    app: AppContainer,
    navigator: AppNavigator,
): GoalSenderViewModel {
    val sender = viewModel(key = "learn-this") { GoalSenderViewModel(app.onboarding, app.analytics) }
    SentGoalOpens(sender, rememberTextFieldState(), navigator)
    return sender
}

internal const val HIDDEN_ALPHA = 0.5f
private const val PICTURE_SHAPE = 3f / 2
private val PICTURE_WIDTH = 768.dp
private val PICTURE_BESIDE = 900.dp
