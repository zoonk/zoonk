package com.zoonk.android.feature.people

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.LazyGridScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.BRAND_COLUMN_WIDTH
import com.zoonk.android.feature.brands.PRESS_ROOM
import com.zoonk.android.feature.brands.rows
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.OwnPage
import kotlinx.serialization.json.add

internal fun LazyGridScope.ownExperience(
    page: OwnPage,
    pages: OwnPageViewModel,
    navigate: (AppRoute) -> Unit,
) {
    fun add(isSchool: Boolean) = pages.open(PageSheet.Role(PageSheet.newId(), isNew = true, isSchool = isSchool))
    places(
        page.experience.map { it.shown() },
        pressRoom = PRESS_ROOM,
        add = { isSchool -> AddButton(if (isSchool) R.string.people_add_school else R.string.people_add_job) { add(isSchool) } },
    ) { place, role, wordsStart ->
        OwnRole(role, place, wordsStart) { pages.open(PageSheet.Role(role.id.toString(), isNew = false)) }
        // Its words end with room to press, so its pictures end with as much.
        RolePictures(role.projects, Modifier.padding(start = wordsStart, bottom = PRESS_ROOM)) {
            navigate(AppRoute.PersonProject(page.username, it.id.toString()))
        }
    }
}

/** A job as others see it, which opens to change it. One they hid is faint. */
@Composable
private fun OwnRole(
    role: ShownRole,
    place: ShownPlace,
    wordsStart: Dp,
    onOpen: () -> Unit,
) = Row(
    Modifier
        .fillMaxWidth()
        .bleed(PRESS_ROOM)
        .clip(RoundedCornerShape(ZoonkRadius.lg))
        .clickable(role = Role.Button, onClick = onOpen)
        .padding(PRESS_ROOM)
        .alpha(if (role.isShown) 1f else HIDDEN_ALPHA),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    RoleWords(role, place, wordsStart, Modifier.weight(1f))
    ListRowChevron()
}

@Composable
private fun AddButton(
    @StringRes title: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) = OutlinedButton(onClick = onClick, modifier = modifier, leadingIcon = { ButtonIcon(R.drawable.ic_add) }) {
    Text(stringResource(title))
}

/** The first of its kind, in the place a list of them starts. */
private fun LazyGridScope.addFirst(
    @StringRes title: Int,
    onClick: () -> Unit,
) = wide(key = "add-first") { AddButton(title, Modifier.padding(top = 16.dp), onClick) }

internal fun LazyGridScope.ownProjects(
    page: OwnPage,
    across: Int,
    pages: OwnPageViewModel,
    navigate: (AppRoute) -> Unit,
) {
    fun add() = pages.open(PageSheet.Project(PageSheet.newId(), isNew = true))
    if (page.projects.isEmpty()) {
        addFirst(R.string.people_add_project, ::add)
        return
    }
    projects(
        page.projects.map { it.shown() },
        across,
        end = { project -> RowSwitch(project.title, project.isShown) { pages.show(PageSection.Projects, project.id, it) } },
    ) { navigate(AppRoute.PersonProject(page.username, it.id.toString())) }
    wide(key = "add-project") { AddButton(R.string.people_add_project, Modifier.padding(top = 28.dp), ::add) }
}

internal fun LazyGridScope.ownSkills(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    fun add() = pages.open(PageSheet.Skill(PageSheet.newId(), isNew = true))
    if (page.skills.isEmpty()) {
        addFirst(R.string.people_add_skill, ::add)
        return
    }
    wide(key = "on-your-page") { OnYourPage() }
    rows(page.skills, key = { "skill-${it.id}" }) { skill ->
        val facts = skill.facts
        SwitchedRow(
            facts.shownName(),
            skill.isShown,
            onSwitch = { pages.show(PageSection.Skills, skill.id, it) },
            supporting = facts.detail().ifEmpty { null },
            leading = { if (facts.test != null) DoneMark() },
        ) { pages.open(PageSheet.Skill(skill.id.toString(), isNew = false)) }
    }
    wide(key = "add-skill") { AddRow(R.string.people_add_skill, onClick = ::add) }
}

internal fun LazyGridScope.ownInterests(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    if (page.interests.isEmpty()) {
        addFirst(R.string.people_add_interest) { pages.open(PageSheet.AddInterest) }
        return
    }
    wide(key = "on-your-page") { OnYourPage() }
    rows(page.interests, key = { "interest-${it.id}" }) { interest ->
        SwitchedRow(
            interest.title,
            interest.isShown,
            onSwitch = { pages.show(PageSection.Interests, interest.id, it) },
            by = interest.line,
            leading = {
                InterestKind
                    .of(
                        interest.verb.value,
                    )?.let { MarkIcon(it.icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            },
        ) { pages.open(PageSheet.Interest(interest.id.toString())) }
    }
    wide(key = "add-interest") { AddRow(R.string.people_add_interest) { pages.open(PageSheet.AddInterest) } }
}

/** What the switches under it decide. */
@Composable
private fun OnYourPage() =
    Text(
        stringResource(R.string.people_on_your_page),
        Modifier.widthIn(max = FORM_WIDTH).fillMaxWidth().padding(top = 16.dp),
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.End,
        style = MaterialTheme.typography.labelMedium,
    )

/** A thing that opens to change it, beside the switch for whether others see it. */
@Composable
private fun SwitchedRow(
    title: String,
    isShown: Boolean,
    onSwitch: (Boolean) -> Unit,
    supporting: String? = null,
    /** Who made it, at the words' end. */
    by: String? = null,
    leading: @Composable () -> Unit,
    onOpen: () -> Unit,
) = Row(verticalAlignment = Alignment.CenterVertically) {
    ListRow(
        headline = { Text(title, color = if (isShown) Color.Unspecified else MaterialTheme.colorScheme.onSurfaceVariant) },
        modifier = Modifier.weight(1f),
        onClick = onOpen,
        leading = leading,
        supporting = listRowDescription(supporting),
        meta = by?.let { { Text(it, style = MaterialTheme.typography.bodySmall) } },
        chevron = false,
    )
    Box(Modifier.padding(end = LIST_ITEM_INSET)) { RowSwitch(title, isShown, onSwitch) }
}

/** Whether others see one thing. It changes as it's pressed. */
@Composable
internal fun RowSwitch(
    name: String,
    isOn: Boolean,
    onChange: (Boolean) -> Unit,
) = Switch(checked = isOn, onCheckedChange = onChange, modifier = Modifier.semantics { contentDescription = name })

@Composable
private fun AddRow(
    @StringRes title: Int,
    onClick: () -> Unit,
) = Column(Modifier.widthIn(max = BRAND_COLUMN_WIDTH).bleed(LIST_ITEM_INSET)) {
    ListDivider()
    ListRow(
        headline = { Text(stringResource(title)) },
        onClick = onClick,
        leading = { MarkIcon(R.drawable.ic_add, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        chevron = false,
    )
}
