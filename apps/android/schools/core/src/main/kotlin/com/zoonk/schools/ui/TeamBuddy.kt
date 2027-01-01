package com.zoonk.schools.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.Dp
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyKind
import com.zoonk.android.ui.characters.BuddyLook
import com.zoonk.android.ui.characters.StandingBuddy
import com.zoonk.android.ui.components.Belt
import com.zoonk.schools.api.models.StudentBuddy

/** One for each table, in the order the class's wall shows them. They're the learner's own friends, so nobody is a color or a number. */
val TEAM_BUDDIES = listOf(BuddyKind.Beep, BuddyKind.Noodle, BuddyKind.Zu, BuddyKind.Otto)

/** Grown and awake for everybody: at school nothing about a buddy is earned or lost. */
fun schoolLook(kind: BuddyKind) = BuddyLook(kind, belt = Belt.Black)

val StudentBuddy.look: BuddyLook get() = schoolLook(BuddyKind.of(kind.value))

@Composable
fun TeamBuddy(
    team: Int,
    height: Dp,
    isHappy: Boolean = false,
) = StandingBuddy(
    schoolLook(TEAM_BUDDIES[team]),
    height,
    expression = if (isHappy) BuddyExpression.Cheer else BuddyExpression.Happy,
)
