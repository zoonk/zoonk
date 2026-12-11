package com.zoonk.android.navigation

import androidx.annotation.StringRes
import com.zoonk.android.R

enum class AppTab(
    val root: AppRoute,
    @param:StringRes val label: Int,
    val icon: PlaceIcon,
) {
    Today(AppRoute.Today, R.string.navigation_today, PlaceIcon.Today),
    Plan(AppRoute.Plan(), R.string.navigation_plan, PlaceIcon.Plan),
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
    Speaking(AppRoute.Speaking(), R.string.navigation_speaking, PlaceIcon.Speaking),
    SavedLessons(AppRoute.SavedLessons, R.string.navigation_saved_lessons, PlaceIcon.SavedLessons),
    CompletedLessons(AppRoute.CompletedLessons, R.string.navigation_completed_lessons, PlaceIcon.CompletedLessons),
    ;

    fun isShowing(route: AppRoute): Boolean =
        when (this) {
            Speaking -> route is AppRoute.Speaking
            MindMaps -> route is AppRoute.MindMaps
            Exam -> route is AppRoute.Exam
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
