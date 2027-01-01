package com.zoonk.schools.ui

import androidx.compose.runtime.staticCompositionLocalOf
import com.zoonk.schools.data.PeopleHere

/** Whose screens these are ([PeopleHere.current]) and the school their menu shows ([PeopleHere.school]). */
val LocalPeopleHere = staticCompositionLocalOf<PeopleHere> { error("Nobody is signed in outside the app's own frame") }

val LocalHasAlarm = staticCompositionLocalOf { false }
