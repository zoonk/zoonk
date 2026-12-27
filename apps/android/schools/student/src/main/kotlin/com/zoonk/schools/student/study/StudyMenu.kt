package com.zoonk.schools.student.study

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import com.zoonk.android.ui.components.DropdownMenu
import com.zoonk.android.ui.components.MoreButton
import com.zoonk.schools.R
import com.zoonk.schools.navigation.SchoolNavigator
import com.zoonk.schools.navigation.TalkPage
import com.zoonk.schools.student.signing.SigningChoice
import com.zoonk.schools.student.signing.SigningItem
import com.zoonk.android.R as ZoonkR

/** In the menu of everything a student does, whatever they're in the middle of. */
@Composable
internal fun TalkItem(
    navigator: SchoolNavigator,
    close: () -> Unit,
) {
    DropdownMenuItem(
        text = { Text(stringResource(R.string.school_talk_title)) },
        onClick = {
            close()
            navigator.open(TalkPage)
        },
        leadingIcon = { Icon(painterResource(ZoonkR.drawable.ic_volunteer_activism), contentDescription = null) },
    )
}

/** A student's own lines in the account's menu. */
@Composable
fun StudentMenuItems(
    navigator: SchoolNavigator,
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
    TalkItem(navigator, close)
}

/** For a task that takes the whole window, where the account's menu isn't. */
@Composable
internal fun StudyMenu(
    navigator: SchoolNavigator,
    /** What's on the screen has a line of its own. */
    own: (@Composable (close: () -> Unit) -> Unit)? = null,
    signing: SigningChoice? = null,
) {
    var isOpen by rememberSaveable { mutableStateOf(false) }
    Box {
        MoreButton(onClick = { isOpen = true }, contentDescription = stringResource(ZoonkR.string.player_screen_options))
        DropdownMenu(expanded = isOpen, onDismissRequest = { isOpen = false }) {
            val close = { isOpen = false }
            own?.invoke(close)
            signing?.let { SigningItem(it, close) }
            TalkItem(navigator, close)
        }
    }
}
