package com.zoonk.android.feature.people

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.zoonk.android.R
import com.zoonk.android.data.value
import com.zoonk.android.feature.brands.BRAND_COLUMN_WIDTH
import com.zoonk.android.feature.brands.PRESS_ROOM
import com.zoonk.android.feature.brands.empty
import com.zoonk.android.feature.brands.opens
import com.zoonk.android.feature.brands.rows
import com.zoonk.android.feature.brands.wide
import com.zoonk.android.navigation.AppRoute
import com.zoonk.android.ui.components.ButtonIcon
import com.zoonk.android.ui.components.DoneMark
import com.zoonk.android.ui.components.EmptyState
import com.zoonk.android.ui.components.LIST_ITEM_INSET
import com.zoonk.android.ui.components.ListDivider
import com.zoonk.android.ui.components.ListRow
import com.zoonk.android.ui.components.ListRowChevron
import com.zoonk.android.ui.components.ListRowPlus
import com.zoonk.android.ui.components.MarkIcon
import com.zoonk.android.ui.components.OnFirstLine
import com.zoonk.android.ui.components.OutlinedButton
import com.zoonk.android.ui.components.Switch
import com.zoonk.android.ui.components.bleed
import com.zoonk.android.ui.components.companyMarkSize
import com.zoonk.android.ui.components.dashedBorder
import com.zoonk.android.ui.components.listRowDescription
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.api.models.OwnPage
import kotlinx.serialization.json.add

internal fun LazyGridScope.ownExperience(
    page: OwnPage,
    pages: OwnPageViewModel,
    navigate: (AppRoute) -> Unit,
) {
    places(page.experience.map { it.shown() }, navigate, roleGap = 0.dp) { place, role ->
        OwnRole(role, place.name) { pages.open(PageSheet.Role(role.id.toString(), isNew = false)) }
        RolePictures(role.projects) { navigate(AppRoute.PersonProject(page.username, it.id.toString())) }
    }

    fun add(isSchool: Boolean) = pages.open(PageSheet.Role(PageSheet.newId(), isNew = true, isSchool = isSchool))
    wide(key = "add-place") {
        if (page.experience.isEmpty()) {
            Column(Modifier.padding(top = 16.dp)) {
                AddPlace(R.string.people_add_job, R.drawable.ic_work) { add(isSchool = false) }
                AddPlace(R.string.people_add_school, R.drawable.ic_school) { add(isSchool = true) }
            }
        } else {
            AddPlace(R.string.people_add_job_or_school, R.drawable.ic_add, Modifier.padding(top = 24.dp)) { add(isSchool = false) }
        }
    }
}

/** A job as others see it, which opens to change it. One they hid is faint. */
@Composable
private fun OwnRole(
    role: ShownRole,
    company: String,
    onOpen: () -> Unit,
) = Row(
    Modifier
        .fillMaxWidth()
        .bleed(PRESS_ROOM)
        .clip(RoundedCornerShape(ZoonkRadius.lg))
        .clickable(role = Role.Button, onClick = onOpen)
        .padding(horizontal = PRESS_ROOM, vertical = 4.dp)
        .alpha(if (role.isShown) 1f else HIDDEN_ALPHA),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
) {
    RoleWords(role, company, Modifier.weight(1f))
    OnFirstLine(MaterialTheme.typography.titleMedium) { ListRowChevron() }
}

/** Something to add, in the shape it takes once it's there. */
@Composable
private fun AddPlace(
    @StringRes title: Int,
    @DrawableRes icon: Int,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) = Row(
    modifier.widthIn(max = FORM_WIDTH).opens(onClick),
    horizontalArrangement = Arrangement.spacedBy(16.dp),
    verticalAlignment = Alignment.CenterVertically,
) {
    val size = companyMarkSize(PLACE_MARK)
    Box(
        Modifier.size(size).dashedBorder(1.dp, MaterialTheme.colorScheme.outline, RoundedCornerShape(size * PLACE_CORNER_SHARE)),
        contentAlignment = Alignment.Center,
    ) { MarkIcon(icon, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
    Text(stringResource(title), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.SemiBold))
    if (icon != R.drawable.ic_add) ListRowPlus()
}

internal fun LazyGridScope.ownProjects(
    page: OwnPage,
    across: Int,
    pages: OwnPageViewModel,
    navigate: (AppRoute) -> Unit,
) {
    val add: @Composable () -> Unit = {
        OutlinedButton(
            onClick = { pages.open(PageSheet.Project(PageSheet.newId(), isNew = true)) },
            leadingIcon = { ButtonIcon(R.drawable.ic_add) },
        ) { Text(stringResource(R.string.people_add_project)) }
    }
    if (page.projects.isEmpty()) {
        empty {
            EmptyState(
                stringResource(R.string.people_projects_empty),
                stringResource(R.string.people_projects_empty_line),
                R.drawable.ic_image,
                action = add,
            )
        }
        return
    }
    projects(
        page.projects.map { it.shown() },
        across,
        end = { project -> RowSwitch(project.title, project.isShown) { pages.show(PageSection.Projects, project.id, it) } },
    ) { navigate(AppRoute.PersonProject(page.username, it.id.toString())) }
    wide(key = "add-project") { Box(Modifier.padding(top = 28.dp)) { add() } }
}

internal fun LazyGridScope.ownSkills(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    if (page.skills.isNotEmpty()) wide(key = "on-your-page") { OnYourPage() }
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
    wide(key = "add-skill") {
        AddRow(R.string.people_add_skill, isFirst = page.skills.isEmpty()) { pages.open(PageSheet.Skill(PageSheet.newId(), isNew = true)) }
    }
}

internal fun LazyGridScope.ownInterests(
    page: OwnPage,
    pages: OwnPageViewModel,
) {
    if (page.interests.isEmpty()) {
        empty {
            EmptyState(stringResource(R.string.people_interests_empty), description = null, R.drawable.ic_favorite) {
                OutlinedButton(onClick = { pages.open(PageSheet.AddInterest) }, leadingIcon = { ButtonIcon(R.drawable.ic_add) }) {
                    Text(stringResource(R.string.people_add_interest))
                }
            }
        }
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
    wide(key = "add-interest") { AddRow(R.string.people_add_interest, isFirst = false) { pages.open(PageSheet.AddInterest) } }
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
    isFirst: Boolean,
    onClick: () -> Unit,
) = Column(Modifier.padding(top = if (isFirst) 8.dp else 0.dp).widthIn(max = BRAND_COLUMN_WIDTH).bleed(LIST_ITEM_INSET)) {
    if (!isFirst) ListDivider()
    ListRow(
        headline = { Text(stringResource(title)) },
        onClick = onClick,
        leading = { MarkIcon(R.drawable.ic_add, tint = MaterialTheme.colorScheme.onSurfaceVariant) },
        chevron = false,
    )
}
