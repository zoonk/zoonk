package com.zoonk.android.feature.howitworks

import androidx.annotation.StringRes
import com.zoonk.android.R
import com.zoonk.api.models.PathGoal

/** Main's `BeatKey`, one thing a plan comes with: what the learner gets and a line on what it means. Analytics sends [key]. */
internal enum class Beat(
    val key: String,
    @param:StringRes val title: Int,
    @param:StringRes val text: Int,
) {
    Ask("ask", R.string.how_it_works_ask_title, R.string.how_it_works_ask_text),
    Certificate("certificate", R.string.how_it_works_certificate_title, R.string.how_it_works_certificate_text),
    Do("do", R.string.how_it_works_do_title, R.string.how_it_works_do_text),
    Duel("duel", R.string.how_it_works_duel_title, R.string.how_it_works_duel_text),
    Further("further", R.string.how_it_works_further_title, R.string.how_it_works_further_text),
    Map("map", R.string.how_it_works_map_title, R.string.how_it_works_map_text),
    Mock("mock", R.string.how_it_works_mock_title, R.string.how_it_works_mock_text),
    Order("order", R.string.how_it_works_order_title, R.string.how_it_works_order_text),
    Place("place", R.string.how_it_works_place_title, R.string.how_it_works_place_text),
    Plus("plus", R.string.how_it_works_plus_title, R.string.how_it_works_plus_text),
    Returns("returns", R.string.how_it_works_returns_title, R.string.how_it_works_returns_text),
    Situations("situations", R.string.how_it_works_situations_title, R.string.how_it_works_situations_text),
    Skip("skip", R.string.how_it_works_skip_title, R.string.how_it_works_skip_text),
    Speak("speak", R.string.how_it_works_speak_title, R.string.how_it_works_speak_text),
    Start("start", R.string.how_it_works_start_title, R.string.how_it_works_start_text),
    Words("words", R.string.how_it_works_words_title, R.string.how_it_works_words_text),
    YourWay("yourWay", R.string.how_it_works_your_way_title, R.string.how_it_works_your_way_text),
}

/** What each kind of goal comes with, the most useful first, since a learner can leave at any of them. */
internal val PathGoal.Kind.beats: List<Beat>
    get() =
        when (this) {
            PathGoal.Kind.EXAM -> {
                listOf(
                    Beat.Order,
                    Beat.Do,
                    Beat.Ask,
                    Beat.Skip,
                    Beat.Returns,
                    Beat.Mock,
                    Beat.Map,
                    Beat.Duel,
                    Beat.Plus,
                    Beat.Place,
                )
            }

            PathGoal.Kind.LANGUAGE -> {
                listOf(
                    Beat.Situations,
                    Beat.Speak,
                    Beat.Words,
                    Beat.YourWay,
                    Beat.Ask,
                    Beat.Skip,
                    Beat.Certificate,
                    Beat.Plus,
                    Beat.Place,
                )
            }

            PathGoal.Kind.LEARN -> {
                listOf(
                    Beat.Start,
                    Beat.Do,
                    Beat.Ask,
                    Beat.Skip,
                    Beat.Returns,
                    Beat.Map,
                    Beat.Duel,
                    Beat.Certificate,
                    Beat.Plus,
                    Beat.Place,
                )
            }

            PathGoal.Kind.EXPLAIN, PathGoal.Kind.UNKNOWN_DEFAULT_OPEN_API -> {
                listOf(
                    Beat.Do,
                    Beat.Ask,
                    Beat.Further,
                    Beat.Plus,
                )
            }
        }
