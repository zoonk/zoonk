package com.zoonk.schools.app

import androidx.annotation.StringRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.glyphScale
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.theme.ZoonkRadius
import com.zoonk.schools.R
import com.zoonk.schools.api.models.WhoAmIOutputSchoolsInner
import com.zoonk.schools.data.PeopleHere
import com.zoonk.schools.data.PersonHere
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PersonFace
import com.zoonk.schools.ui.SchoolCrest
import com.zoonk.schools.ui.ShownSchool
import com.zoonk.schools.ui.initialsOf
import com.zoonk.schools.ui.look
import com.zoonk.android.R as ZoonkR

private val WhoAmIOutputSchoolsInner.shown get() = ShownSchool(name, color, crestUrl)

/** Whose app this is, and every other school this phone's person belongs to. Opening one asks nothing. */
@Composable
internal fun SchoolMenu(
    here: PeopleHere,
    onOpen: (PersonHere, schoolId: String) -> Unit,
) {
    val current = here.school ?: return
    val all = here.people.flatMap { person -> person.who.schools.map { person to it } }
    if (all.size < 2) return SchoolName(current, isMenu = false)

    var isOpen by rememberSaveable { mutableStateOf(false) }
    Box {
        val shape = RoundedCornerShape(ZoonkRadius.lg)
        Box(Modifier.clip(shape).clickable(role = Role.Button) { isOpen = true }.heightIn(min = 48.dp), Alignment.CenterStart) {
            SchoolName(current, isMenu = true)
        }
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }, modifier = Modifier.widthIn(min = 280.dp)) {
            all.forEach { (person, school) ->
                val isCurrent = person == here.current && school.id == current.id
                SchoolOption(school, isCurrent) {
                    isOpen = false
                    if (!isCurrent) onOpen(person, school.id)
                }
            }
        }
    }
}

@Composable
private fun SchoolName(
    school: WhoAmIOutputSchoolsInner,
    isMenu: Boolean,
) {
    val openOther = stringResource(R.string.school_menu_open)
    Row(
        if (isMenu) Modifier.semantics(mergeDescendants = true) { contentDescription = school.name + openOther } else Modifier,
        Arrangement.spacedBy(10.dp),
        Alignment.CenterVertically,
    ) {
        SchoolCrest(school.shown)
        Text(
            school.name,
            Modifier.weight(1f, fill = false),
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.titleSmall,
        )
        if (isMenu) {
            Icon(painterResource(ZoonkR.drawable.ic_expand_more), null, Modifier.size(20.dp), MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** A school and what they are there. */
@Composable
private fun SchoolOption(
    school: WhoAmIOutputSchoolsInner,
    isCurrent: Boolean,
    onPick: () -> Unit,
) {
    val jobs = school.roles.mapNotNull { role -> role.name ?: roleName(role.role)?.let { stringResource(it) } }.distinct()
    val what = jobs + listOfNotNull(stringResource(R.string.school_family).takeIf { school.isFamily })
    Row(
        Modifier
            .selectable(isCurrent, role = Role.RadioButton, onClick = onPick)
            .heightIn(min = 56.dp)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
    ) {
        SchoolCrest(school.shown, size = 32.dp)
        Column(Modifier.weight(1f)) {
            Text(school.name, style = MaterialTheme.typography.titleSmall)
            if (what.isNotEmpty()) {
                Text(
                    formatList(what, currentLocale()),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                )
            }
        }
        if (isCurrent) Icon(painterResource(ZoonkR.drawable.ic_check), contentDescription = null, Modifier.size(20.dp))
    }
}

/** Null for a job this build has no word for, which then goes unsaid. */
@StringRes
private fun roleName(role: String): Int? =
    when (role) {
        "coordinator" -> R.string.school_role_coordinator
        "counselor" -> R.string.school_role_counselor
        "finance" -> R.string.school_role_finance
        "office" -> R.string.school_role_office
        "principal" -> R.string.school_role_principal
        "substitute" -> R.string.school_role_substitute
        "teacher", "teacherAlone" -> R.string.school_role_teacher
        "townOffice" -> R.string.school_role_town_office
        else -> null
    }

/** Who is signed in, and the way out, which the next person holding this phone needs in sight. */
@Composable
internal fun AccountMenu(
    person: PersonHere,
    onLogOut: () -> Unit,
    /** It starts the bar, where a student's own face is, or ends it. */
    startsBar: Boolean,
    /** What's a student's own or an adult's, above the way out. Each line closes the menu it's in. */
    ownItems: @Composable (close: () -> Unit) -> Unit = {},
) {
    val name = person.who.name.orEmpty()
    val email = person.who.email
    val label = stringResource(ZoonkR.string.navigation_user_menu)
    var isOpen by rememberSaveable { mutableStateOf(false) }
    // The face's own edge is on the page's margin. At its end the bar leaves the room of a smaller glyph's button.
    Box(Modifier.offset(x = if (startsBar) (-8).dp else (-4).dp)) {
        IconButton(onClick = { isOpen = true }, modifier = Modifier.semantics { contentDescription = "$label, $name" }) {
            AccountFace(person, size = 32.dp)
        }
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }, modifier = Modifier.widthIn(min = 240.dp)) {
            Row(
                Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                Arrangement.spacedBy(12.dp),
                Alignment.CenterVertically,
            ) {
                AccountFace(person, size = 32.dp * glyphScale())
                Column {
                    Text(name, style = MaterialTheme.typography.titleSmall)
                    if (email != null && email != name) {
                        Text(email, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
            HorizontalDivider()
            ownItems { isOpen = false }
            DropdownMenuItem(
                text = { Text(stringResource(R.string.school_log_out)) },
                onClick = {
                    isOpen = false
                    onLogOut()
                },
                leadingIcon = { Icon(painterResource(ZoonkR.drawable.ic_logout), contentDescription = null) },
            )
        }
    }
}

/** A student's is the buddy they picked. */
@Composable
private fun AccountFace(
    person: PersonHere,
    size: Dp,
) {
    val buddy = person.who.buddy
    if (buddy == null) {
        val personId = LocalPeopleHere.current.school?.personId ?: person.who.accountId.toString()
        PersonFace(personId, initialsOf(person.who.name.orEmpty()), size = size)
    } else {
        Buddy(buddy.look, Modifier.size(size), crop = BuddyCrop.Face)
    }
}

/** Where an adult writes to our team. */
@Composable
internal fun HelpItem(
    close: () -> Unit,
    onOpen: () -> Unit,
) = DropdownMenuItem(
    text = { Text(stringResource(ZoonkR.string.account_menu_help)) },
    onClick = {
        close()
        onOpen()
    },
    leadingIcon = { Icon(painterResource(ZoonkR.drawable.ic_help), contentDescription = null) },
)
