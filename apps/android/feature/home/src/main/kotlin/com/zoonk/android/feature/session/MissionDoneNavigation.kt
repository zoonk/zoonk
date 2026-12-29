package com.zoonk.android.feature.session

import androidx.navigation3.runtime.EntryProviderScope
import androidx.navigation3.runtime.NavKey
import com.zoonk.android.feature.story.Story
import com.zoonk.android.feature.story.StoryBeat
import com.zoonk.android.navigation.AppNavigator
import com.zoonk.android.navigation.AppRoute

/** A finished mission's one-screen story over where its press was going: Continue and ✕ uncover it. */
fun EntryProviderScope<NavKey>.missionDoneEntries(navigator: AppNavigator) {
    entry<AppRoute.MissionDone> { route ->
        Story(
            beats = listOf(StoryBeat.MissionDone("missionDone:${route.mission}", route.mission, route.total, route.next, route.nextSteps)),
            live = true,
            onClose = navigator::back,
            navigate = navigator::open,
            onDone = navigator::back,
        )
    }
}
