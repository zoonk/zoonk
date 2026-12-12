package com.zoonk.android.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import com.zoonk.android.app.AppContainer
import com.zoonk.android.data.collectShown
import com.zoonk.android.data.value
import com.zoonk.android.feature.audio.SoundCue
import com.zoonk.android.feature.mindmaps.FinishedChapterMoment
import com.zoonk.android.feature.session.StoryUpNext
import com.zoonk.android.feature.session.keepGoing
import com.zoonk.android.feature.story.StoryHost
import com.zoonk.api.models.Buddy
import com.zoonk.api.models.FinishedChapter
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.launch

@Composable
fun rememberStoryHost(
    app: AppContainer,
    navigator: AppNavigator,
): StoryHost {
    LaunchedEffect(app.sounds) { app.sounds.preload(storySounds) }
    val scope = rememberCoroutineScope()
    return remember(app, navigator, scope) {
        StoryHost(
            chapterMap = { goalId, chapter ->
                FinishedChapterMoment(FinishedChapter(chapter.chapterId, goalId, chapter.title), app, navigator::open)
            },
            upNext = { StoryUpNext(it, app, navigator) },
            learnerBuddy = {
                val summary by app.learnerSummary.summary.collectShown()
                summary.value?.buddy
            },
            soundsOn = {
                val profile by app.learningProfile.profile.collectShown()
                profile.value?.soundsEnabled ?: true
            },
            sounds = app.sounds,
            markMilestoneShown = { id -> scope.launch(start = CoroutineStart.UNDISPATCHED) { app.milestoneViews.markShown(id) } },
            markCertificateShown = { code -> scope.launch(start = CoroutineStart.UNDISPATCHED) { app.certificates.markShown(code) } },
            wearGlasses = { glasses ->
                app.learningProfile.setBuddyGlasses(Buddy.Glasses.entries.first { it.value == glasses.key })
            },
            reminders = app.reminders,
            keepGoing = app.plans::keepGoing,
            openNextLevel = { navigator.showRoot(AppTab.Today) },
        )
    }
}

private val storySounds =
    listOf(SoundCue.Done, SoundCue.Mission, SoundCue.Level, SoundCue.Fanfare, SoundCue.Shatter, SoundCue.Encore)
