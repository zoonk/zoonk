package com.zoonk.schools.student.buddy

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.schools.api.models.StudentBuddy
import com.zoonk.schools.ui.LocalPeopleHere
import com.zoonk.schools.ui.schoolLook

internal val StudentBuddy.look: BuddyLook get() = schoolLook(BuddyKind.of(kind.value))

/** The signed-in student's, or null until they pick one. */
@Composable
internal fun ownBuddy(): StudentBuddy? =
    LocalPeopleHere.current.current
        ?.who
        ?.takeIf { (it.age ?: 18) < 18 }
        ?.buddy

@Composable
private fun StudentBuddy.shownName(): String = buddyName(BuddyKind.of(kind.value), name)

/** What TalkBack calls the drawing. */
@Composable
internal fun Modifier.named(buddy: StudentBuddy): Modifier {
    val name = buddy.shownName()
    return semantics {
        contentDescription = name
        role = Role.Image
    }
}

/** Cheers where their work ends, whatever they got right. Nothing for one who hasn't picked theirs. */
@Composable
internal fun BuddyCheer(modifier: Modifier = Modifier) {
    val buddy = ownBuddy() ?: return
    StandingBuddy(buddy.look, CHEER_HEIGHT, modifier.named(buddy), reaction = ActReaction(BuddyAct.Cheer))
}

private val CHEER_HEIGHT = 112.dp
