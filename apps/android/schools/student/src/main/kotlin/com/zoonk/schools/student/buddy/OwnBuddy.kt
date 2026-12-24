package com.zoonk.schools.student.buddy

import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.Buddy
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyCrop
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.characters.buddyName
import com.zoonk.android.ui.components.Belt
import com.zoonk.schools.api.models.StudentBuddy
import com.zoonk.schools.ui.Face
import com.zoonk.schools.ui.LocalPeopleHere

/** Grown and awake for everybody: at school nothing about a buddy is earned or lost. */
internal fun schoolLook(kind: BuddyKind) = BuddyLook(kind, belt = Belt.Black)

internal val StudentBuddy.look: BuddyLook get() = schoolLook(BuddyKind.of(kind.value))

/** The signed-in student's, or null until they pick one. */
@Composable
internal fun ownBuddy(): StudentBuddy? =
    LocalPeopleHere.current.current
        ?.who
        ?.buddy

@Composable
internal fun StudentBuddy.shownName(): String = buddyName(BuddyKind.of(kind.value), name)

/** Their buddy's face in the place of their initials, once they picked one. */
@Composable
fun StudentFace(
    initials: String,
    size: Dp,
) {
    val buddy = ownBuddy() ?: return Face(initials, size = size)
    Buddy(buddy.look, Modifier.size(size), crop = BuddyCrop.Face)
}

/** Cheers where their work ends, whatever they got right. Nothing for one who hasn't picked theirs. */
@Composable
internal fun BuddyCheer(modifier: Modifier = Modifier) {
    val buddy = ownBuddy() ?: return
    StandingBuddy(buddy.look, CHEER_HEIGHT, modifier, reaction = ActReaction(BuddyAct.Cheer), label = buddy.shownName())
}

private val CHEER_HEIGHT = 112.dp
