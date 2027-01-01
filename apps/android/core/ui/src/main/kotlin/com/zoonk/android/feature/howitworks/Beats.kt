package com.zoonk.android.feature.howitworks

import androidx.annotation.StringRes
import com.zoonk.android.R
import com.zoonk.api.models.PathGoal

/**
 * One moment of studying: how it usually goes, how it goes here, and the press that turns one into the other. [key] is
 * main's name for it, which analytics sends.
 */
internal enum class Beat(
    val key: String,
    @param:StringRes val usual: Int,
    @param:StringRes val here: Int,
    @param:StringRes val action: Int,
) {
    Order("order", R.string.how_it_works_order_usual, R.string.how_it_works_order_here, R.string.how_it_works_order_action),
    Do("do", R.string.how_it_works_do_usual, R.string.how_it_works_do_here, R.string.how_it_works_do_action),
    Returns("returns", R.string.how_it_works_returns_usual, R.string.how_it_works_returns_here, R.string.how_it_works_returns_action),
    Place("place", R.string.how_it_works_place_usual, R.string.how_it_works_place_here, R.string.how_it_works_place_action),
    Situations(
        "situations",
        R.string.how_it_works_situations_usual,
        R.string.how_it_works_situations_here,
        R.string.how_it_works_situations_action,
    ),
    Speak("speak", R.string.how_it_works_speak_usual, R.string.how_it_works_speak_here, R.string.how_it_works_speak_action),
    Words("words", R.string.how_it_works_words_usual, R.string.how_it_works_words_here, R.string.how_it_works_words_action),
    Start("start", R.string.how_it_works_start_usual, R.string.how_it_works_start_here, R.string.how_it_works_start_action),
}

/** What each kind of goal's plan does that the usual way doesn't, in the order a learner meets it. */
internal val PathGoal.Kind.beats: List<Beat>
    get() =
        when (this) {
            PathGoal.Kind.EXAM -> listOf(Beat.Order, Beat.Do, Beat.Returns, Beat.Place)
            PathGoal.Kind.LANGUAGE -> listOf(Beat.Situations, Beat.Speak, Beat.Words, Beat.Place)
            PathGoal.Kind.LEARN -> listOf(Beat.Start, Beat.Do, Beat.Returns, Beat.Place)
            PathGoal.Kind.EXPLAIN, PathGoal.Kind.UNKNOWN_DEFAULT_OPEN_API -> listOf(Beat.Do, Beat.Returns)
        }
