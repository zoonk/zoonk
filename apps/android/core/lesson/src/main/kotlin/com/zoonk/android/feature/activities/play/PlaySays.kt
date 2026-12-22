package com.zoonk.android.feature.activities.play

import androidx.annotation.StringRes
import com.zoonk.android.R

/** What a set calls playing: a singer sings. */
enum class PlaySays(
    @param:StringRes val along: Int,
    @param:StringRes val played: Int,
    @param:StringRes val playedAlong: Int,
) {
    Played(R.string.activities_play_along, R.string.activities_play_played, R.string.activities_play_played_along),
    Sung(R.string.activities_play_sing_along, R.string.activities_play_sung, R.string.activities_play_sung_along),
}
