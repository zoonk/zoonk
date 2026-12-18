package com.zoonk.android.feature.missions

import com.zoonk.api.models.OnboardingMissions
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.channels.ReceiveChannel

/**
 * The onboarding missions a write finished where no navigator is, such as a store's save on a screen that stays: the
 * app plays each once over the screen on top. A press that moves on plays them itself after navigating. A skip's answer
 * is never heard.
 */
class MissionMoments {
    private val heard = Channel<OnboardingMissions>(Channel.UNLIMITED)

    /** Read by the app's one player. */
    val finished: ReceiveChannel<OnboardingMissions> get() = heard

    fun hear(missions: OnboardingMissions?) {
        if (missions != null && missions.finished.isNotEmpty()) heard.trySend(missions)
    }
}
