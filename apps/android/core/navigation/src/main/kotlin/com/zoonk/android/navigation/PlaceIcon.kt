package com.zoonk.android.navigation

import androidx.annotation.DrawableRes
import com.zoonk.android.R

/** The closest Material Symbols to main's lucide icons and Apple's SF Symbols, named below. */
enum class PlaceIcon(
    @param:DrawableRes val icon: Int,
    @param:DrawableRes val selectedIcon: Int,
) {
    /** lucide Sun, SF sun.max. */
    Today(R.drawable.ic_sunny, R.drawable.ic_sunny_filled),

    /** lucide Map, SF map. */
    Plan(R.drawable.ic_map, R.drawable.ic_map_filled),

    /** lucide Smile, SF face.smiling: the buddy's tab until the summary says which buddy it is. */
    Buddy(R.drawable.ic_mood, R.drawable.ic_mood_filled),

    /** lucide NotebookPen, SF square.and.pencil. */
    Mistakes(R.drawable.ic_edit_square, R.drawable.ic_edit_square_filled),

    /** lucide Bookmark, SF bookmark. */
    SavedLessons(R.drawable.ic_bookmark, R.drawable.ic_bookmark_filled),

    /** lucide History, SF clock.arrow.circlepath; Material's filled history is the same drawing. */
    CompletedLessons(R.drawable.ic_history, R.drawable.ic_history),

    /** lucide Award, SF rosette. */
    Certificates(R.drawable.ic_workspace_premium, R.drawable.ic_workspace_premium_filled),

    /** lucide Timer, SF timer; Material's filled timer is the same drawing. */
    MockExam(R.drawable.ic_timer, R.drawable.ic_timer),

    /** lucide GraduationCap, SF graduationcap. */
    Exam(R.drawable.ic_school, R.drawable.ic_school_filled),

    /** lucide Mic, SF mic. */
    Speaking(R.drawable.ic_mic, R.drawable.ic_mic_filled),

    /** lucide Network, SF point.3.connected.trianglepath.dotted. */
    MindMaps(R.drawable.ic_lan, R.drawable.ic_lan_filled),

    /** lucide ChartNoAxesColumn, SF chart.bar. */
    Statistics(R.drawable.ic_bar_chart, R.drawable.ic_bar_chart_filled),

    /** lucide Brain, SF brain; Material's filled psychology is the same drawing. */
    Level(R.drawable.ic_psychology, R.drawable.ic_psychology),

    /** lucide Zap, SF bolt; Material's filled bolt is the same drawing. */
    Energy(R.drawable.ic_bolt, R.drawable.ic_bolt),

    /** lucide CalendarCheck, SF calendar.badge.checkmark: the days studied, as its row on the overview. */
    Activity(R.drawable.ic_event_available, R.drawable.ic_event_available),

    /** lucide Target, SF target; Material has no filled target. */
    Score(R.drawable.ic_target, R.drawable.ic_target),

    /** lucide ChartSpline, SF chart.xyaxis.line; Material's show chart has no filled drawing. */
    Patterns(R.drawable.ic_show_chart, R.drawable.ic_show_chart),
}
