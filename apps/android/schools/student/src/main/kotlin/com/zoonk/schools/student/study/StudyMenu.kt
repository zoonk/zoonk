package com.zoonk.schools.student.study

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.schools.R
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.TalkPage
import com.zoonk.schools.student.signing.SigningChoice
import com.zoonk.schools.student.signing.SigningItem
import com.zoonk.schools.ui.KindPicture
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.PictureKind
import com.zoonk.android.R as ZoonkR

@Composable
fun TalkButton(navigator: SchoolNavigator) {
    val adult =
        (
            LocalPeopleHere.current.current
                ?.who
                ?.age ?: 18
        ) >= 18
    val label = stringResource(if (adult) R.string.school_talk_somebody else R.string.school_talk_title)
    IconButton({ navigator.open(TalkPage) }, Modifier.semantics { contentDescription = label }) {
        if (adult) {
            Icon(painterResource(ZoonkR.drawable.ic_volunteer_activism), null)
        } else {
            KindPicture(PictureKind.AskAdult, 28.dp)
        }
    }
}

/** A student's own lines in the account's menu. */
@Composable
fun StudentMenuItems(
    close: () -> Unit,
    /** Null without lessons, which a buddy is there to do. */
    onPickBuddy: (() -> Unit)?,
) {
    if (onPickBuddy != null) {
        DropdownMenuItem(
            text = { Text(stringResource(ZoonkR.string.settings_preferences_buddy)) },
            onClick = {
                close()
                onPickBuddy()
            },
            leadingIcon = { Icon(painterResource(ZoonkR.drawable.ic_mood), contentDescription = null) },
        )
    }
}

/** For a task that takes the whole window, where the account's menu isn't. */
@Composable
internal fun StudyMenu(
    navigator: SchoolNavigator,
    /** What's on the screen has a line of its own. */
    own: (@Composable (close: () -> Unit) -> Unit)? = null,
    signing: SigningChoice? = null,
) {
    TalkButton(navigator)
    if (own == null && signing == null) return
    var isOpen by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(ZoonkR.string.player_screen_options))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            val close = { isOpen = false }
            own?.invoke(close)
            signing?.let { SigningItem(it, close) }
        }
    }
}
