package com.zoonk.android.navigation

import androidx.annotation.StringRes
import com.zoonk.android.R

enum class AppTab(
    val root: AppRoute,
    @param:StringRes val label: Int,
    val icon: PlaceIcon,
) {
    Learn(AppRoute.Learn, R.string.navigation_learn, PlaceIcon.Learn),
    Practice(AppRoute.Practice, R.string.navigation_practice, PlaceIcon.Practice),
    Buddy(AppRoute.Buddy(), R.string.navigation_buddy, PlaceIcon.Buddy),
}

/** Only the drawer lists them; narrower windows reach them from the pages that lead to them, as main does under `lg`. */
enum class StudyPlace(
    val route: AppRoute,
    @param:StringRes val label: Int,
    val icon: PlaceIcon,
) {
    Mistakes(AppRoute.Mistakes, R.string.navigation_mistakes, PlaceIcon.Mistakes),
    MindMaps(AppRoute.MindMaps(), R.string.navigation_mind_maps, PlaceIcon.MindMaps),
    MockExam(AppRoute.MockChooser, R.string.navigation_mock_exam, PlaceIcon.MockExam),
    Exam(AppRoute.Exam(), R.string.navigation_exam, PlaceIcon.Exam),
    Speaking(AppRoute.Speaking, R.string.navigation_speaking, PlaceIcon.Speaking),
    Lessons(AppRoute.Lessons(), R.string.navigation_lessons, PlaceIcon.Lessons),
    ;

    fun isShowing(route: AppRoute): Boolean =
        when (this) {
            Speaking -> route == AppRoute.Speaking || route == AppRoute.SpeakingExam || route == AppRoute.YourCalls
            MindMaps -> route is AppRoute.MindMaps
            Exam -> route is AppRoute.Exam
            Lessons -> route is AppRoute.Lessons
            else -> route == this.route
        }
}

/** Main's stats section: its pages, in its nav's order. The drawer's Statistics group lists them after the overview, as main's sidebar does. */
enum class StatsPage(
    val route: AppRoute,
    @param:StringRes val label: Int,
    val icon: PlaceIcon,
) {
    Overview(AppRoute.Statistics, R.string.stats_overview, PlaceIcon.Statistics),
    Level(AppRoute.StatsLevel, R.string.stats_level, PlaceIcon.Level),
    Energy(AppRoute.StatsEnergy, R.string.stats_energy, PlaceIcon.Energy),
    Activity(AppRoute.StatsActivity, R.string.stats_activity, PlaceIcon.Activity),
    Score(AppRoute.StatsScore, R.string.stats_score, PlaceIcon.Score),
    Patterns(AppRoute.StatsPatterns, R.string.stats_patterns, PlaceIcon.Patterns),
}
