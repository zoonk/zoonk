package com.zoonk.android.feature.player

import com.zoonk.android.feature.tutor.TutorIdentity
import com.zoonk.android.ui.characters.BuddyLook

/** The learner's buddy, as every lesson has one: its ask holds the bar's end. */
val testTutor = LessonTutor(TutorIdentity("Sam", BuddyLook())) { _, _, _, _, _ -> }
