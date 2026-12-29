package com.zoonk.android.feature.people

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.zoonk.android.R
import com.zoonk.android.feature.activities.ActivitySortableList
import com.zoonk.android.feature.activities.SortableItem
import com.zoonk.android.feature.onboarding.start.picked
import com.zoonk.android.navigation.PersonTab
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.ButtonSize
import com.zoonk.android.ui.components.MenuSelect
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.OwnPage
import com.zoonk.api.models.PageProjectInput
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.launch
import java.net.URI
import java.util.UUID

/** Something they made: its picture, a title and as much about it as they like. */
@Composable
internal fun ProjectSheet(
    sheet: PageSheet.Project,
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val id = UUID.fromString(sheet.id)
    // One keeps its first save when its picture then fails, so the next press changes it.
    val project = page.projects.firstOrNull { it.id == id }
    val resolver = LocalContext.current.contentResolver
    var picture by rememberSaveable { mutableStateOf<String?>(null) }
    val title = rememberTextFieldState(project?.title.orEmpty())
    val line = rememberTextFieldState(project?.line.orEmpty())
    val about = rememberTextFieldState(project?.about.orEmpty())
    val link = rememberTextFieldState(project?.url.orEmpty())
    var roleId by rememberSaveable(stateSaver = UUID_SAVER) { mutableStateOf(project?.roleId) }
    var skillIds by rememberSaveable(stateSaver = UUIDS_SAVER) { mutableStateOf(project?.skillIds.orEmpty()) }

    // One that can't be used is let go of, so the next press saves without it.
    LaunchedEffect(pages.problem) {
        if (pages.problem == PageOutcome.PictureRefused || pages.problem == PageOutcome.PictureUnreadable) picture = null
    }
    val url = webAddress(link.words)
    val isWrongLink = link.words.isNotEmpty() && url == null
    val typed = listOf(title.words, line.words, about.words, url)

    EditSheet(
        title = stringResource(if (sheet.isNew) R.string.people_add_project else R.string.people_edit_project),
        pages = pages,
        isReady = title.words.isNotEmpty() && !isWrongLink,
        onSave = {
            val input =
                PageProjectInput(
                    title = title.words,
                    about = about.words.ifEmpty { null },
                    line = line.words.ifEmpty { null },
                    roleId = roleId,
                    skillIds = skillIds,
                    url = url?.let(URI::create),
                )
            val file = picture?.let { resolver.picked(it.toUri()) }
            pages.save(
                PageChange.Project(id, isNew = project == null, input),
                typed,
                andThen = file?.let { PageChange.Picture(it, id) },
            )
        },
        onRemove = project?.let { { pages.save(PageChange.Remove(id, PageSection.Projects), work = PageWork.Remove) } },
    ) {
        PictureField(picture ?: project?.imageUrl) { picture = it.toString() }
        PageField(title, pages, PageLimits.PROJECT_TITLE, label = stringResource(R.string.people_project_title))
        PageField(line, pages, PageLimits.PROJECT_LINE, label = stringResource(R.string.people_project_line), minLines = 2)
        PageField(about, pages, PageLimits.ABOUT, label = stringResource(R.string.people_more_about), minLines = 4)
        PageField(
            link,
            pages,
            PageLimits.URL,
            label = stringResource(R.string.people_link),
            placeholder = "example.com",
            isWrong = isWrongLink,
            value = url,
            keyboardOptions = addressKeyboard(),
        )
        if (page.experience.isNotEmpty()) MadeAt(page, roleId) { roleId = it }
        Picks(
            stringResource(R.string.people_skills_in_it),
            page.skills.map { it.id to it.facts.shownName() },
            skillIds,
        ) { skillIds = it }
        if (project != null) {
            SwitchLine(stringResource(R.string.people_on_your_page), project.isShown, pages.rowProblems[sheet.id]) {
                pages.show(PageSection.Projects, id, it, typed)
            }
        }
    }
}

@Composable
private fun MadeAt(
    page: OwnPage,
    roleId: UUID?,
    onPick: (UUID?) -> Unit,
) {
    val alone = stringResource(R.string.people_on_my_own)
    val names = page.jobs().toMap()
    val label = stringResource(R.string.people_made_at)
    FieldGroup(label) {
        MenuSelect(
            label = label,
            options = listOf(null) + names.keys,
            value = roleId,
            optionLabel = { names[it] ?: alone },
            onPick = onPick,
            valueLabel = names[roleId] ?: alone,
        )
    }
}

/** Each of their jobs as a list to choose from names it. */
@Composable
private fun OwnPage.jobs(): List<Pair<UUID, String>> =
    experience.flatMap { place -> place.roles.map { it.id to stringResource(R.string.people_job_at, it.title, place.name) } }

/** What stands for something they made, with the way to choose it. */
@Composable
private fun PictureField(
    picture: String?,
    onPick: (Uri) -> Unit,
) {
    val library = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri -> uri?.let(onPick) }
    val shape = RoundedCornerShape(ZoonkRadius.xl)
    val pick = { library.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }

    if (picture == null) {
        Box(
            Modifier.fillMaxWidth().dashedBorder(1.dp, MaterialTheme.colorScheme.outline, shape).padding(vertical = 36.dp),
            contentAlignment = Alignment.Center,
        ) {
            OutlinedButton(onClick = pick, leadingIcon = { ButtonIcon(R.drawable.ic_image) }) {
                Text(stringResource(R.string.people_picture_add))
            }
        }
    } else {
        Box(contentAlignment = Alignment.BottomEnd) {
            ProjectImage(picture, Modifier.fillMaxWidth().clip(shape))
            OutlinedButton(
                onClick = pick,
                modifier = Modifier.padding(12.dp),
                size = ButtonSize.Small,
                leadingIcon = { ButtonIcon(R.drawable.ic_image) },
                colors =
                    ButtonDefaults.outlinedButtonColors(
                        containerColor = MaterialTheme.colorScheme.surface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    ),
            ) { Text(stringResource(R.string.people_picture_change)) }
        }
    }
}

/** Where a skill of theirs shows, and its name when they typed it. */
@Composable
internal fun EditSkillSheet(
    sheet: PageSheet.Skill,
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val id = UUID.fromString(sheet.id)
    val skill = page.skills.firstOrNull { it.id == id }
    if (skill == null && !sheet.isNew) {
        LaunchedEffect(Unit) { pages.close() }
        return
    }
    // What they learned here keeps its name, and stays on the list for as long as they have it.
    val isTyped = skill?.isTyped ?: true
    val name = rememberTextFieldState(skill?.name.orEmpty())
    var projectIds by rememberSaveable(stateSaver = UUIDS_SAVER) { mutableStateOf(skill?.projectIds.orEmpty()) }
    var roleIds by rememberSaveable(stateSaver = UUIDS_SAVER) { mutableStateOf(skill?.roleIds.orEmpty()) }
    val typed = listOf(name.words)

    EditSheet(
        title =
            when {
                sheet.isNew -> stringResource(R.string.people_add_skill)
                isTyped -> stringResource(R.string.people_edit_skill)
                else -> skill.facts.shownName()
            },
        pages = pages,
        isReady = !isTyped || name.words.isNotEmpty(),
        onSave = {
            pages.save(
                PageChange.Skill(
                    id,
                    isNew = skill == null,
                    name = name.words.takeIf { isTyped },
                    projectIds = projectIds,
                    roleIds = roleIds,
                ),
                typed,
            )
        },
        onRemove =
            if (skill != null && isTyped) {
                { pages.save(PageChange.Remove(id, PageSection.Skills), work = PageWork.Remove) }
            } else {
                null
            },
    ) {
        if (isTyped) PageField(name, pages, PageLimits.SKILL, label = stringResource(R.string.people_skill_name))
        Picks(stringResource(R.string.people_skill_projects), page.projects.map { it.id to it.title }, projectIds) { projectIds = it }
        Picks(stringResource(R.string.people_skill_used), page.jobs(), roleIds) { roleIds = it }
        if (skill != null) {
            SwitchLine(stringResource(R.string.people_on_your_page), skill.isShown, pages.rowProblems[sheet.id]) {
                pages.show(PageSection.Skills, id, it, typed)
            }
        }
    }
}

/** Fingers, a mouse and the arrow keys all move a row here. Jobs go by their dates. */
@Composable
internal fun OrderSheet(
    tab: PersonTab,
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    val section =
        when (tab) {
            PersonTab.Projects -> PageSection.Projects
            PersonTab.Skills -> PageSection.Skills
            PersonTab.Interests, PersonTab.Experience -> PageSection.Interests
        }
    val names =
        when (section) {
            PageSection.Projects -> page.projects.associate { it.id to it.title }
            PageSection.Skills -> page.skills.associate { it.id to it.facts.shownName() }
            else -> page.interests.associate { it.id to it.title }
        }
    var ids by rememberSaveable(stateSaver = UUIDS_SAVER) { mutableStateOf(names.keys.toList()) }

    EditSheet(
        title = stringResource(R.string.people_change_order),
        pages = pages,
        isReady = true,
        onSave = { section.order?.let { pages.save(PageChange.Order(it, ids)) } },
    ) {
        ActivitySortableList(
            ids.mapNotNull { id -> names[id]?.let { SortableItem(id.toString(), it) } },
            tab.label(),
            onReorder = { moved -> ids = moved.map(UUID::fromString) },
        ) { item, _ -> Text(item.label, Modifier.weight(1f)) }
    }
}
