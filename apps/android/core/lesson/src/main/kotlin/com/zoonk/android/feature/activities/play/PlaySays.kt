package com.zoonk.android.feature.activities.play

import androidx.annotation.StringRes
import com.zoonk.android.R

/** What a set calls playing: a singer sings. */
enum class PlaySays(
    @param:StringRes val played: Int,
    @param:StringRes val playedAlong: Int,
) {
    Played(R.string.activities_play_played, R.string.activities_play_played_along),
    Sung(R.string.activities_play_sung, R.string.activities_play_sung_along),
}

val PlaySet.says: PlaySays get() = if (drawing == PlaySet.Drawing.Voice) PlaySays.Sung else PlaySays.Played
