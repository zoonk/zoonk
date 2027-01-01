package com.zoonk.android.feature.player.engine

import com.zoonk.android.feature.player.model.LessonStep
import com.zoonk.android.feature.player.model.PlayableLesson
import com.zoonk.android.feature.player.model.StepContent
import com.zoonk.android.feature.player.steps.forThisApp
import com.zoonk.android.feature.player.steps.isUnsupported

const val LESSON_MAP_STEP_ID = "lesson-map"

/**
 * The lesson's screens as this app plays them ([forThisApp]) and, when it has one, its map, which the queue takes only once the
 * rest is done.
 */
val PlayableLesson.playedSteps: List<LessonStep>
    get() =
        steps.map(LessonStep::forThisApp) +
            listOfNotNull(map?.let { LessonStep(LESSON_MAP_STEP_ID, null, StepContent.Map(it, title, drawing)) })

/** The [PlayableLesson.openers] this app can show: one it can't is no part of this lesson, so nothing waits for it. */
val PlayableLesson.playedOpeners: List<LessonStep>
    get() = openers.map(LessonStep::forThisApp).filterNot { it.isUnsupported }

/** The screens this app couldn't show, which completion names so they don't count; one that came without an id can't be named. */
val LessonPlayerState.unplayableStepIds: List<String>
    get() = steps.values.mapNotNull { (it.content as? StepContent.Unsupported)?.stepId }

internal val LessonPlayerState.isMapAhead: Boolean
    get() = LESSON_MAP_STEP_ID in steps && LESSON_MAP_STEP_ID !in queue && quickCheck == null

val LessonPlayerState.lessonMap: StepContent.Map?
    get() = steps[LESSON_MAP_STEP_ID]?.content as? StepContent.Map

/** The lesson's own screens as the server knows them, leaving out the map the player adds and the screens it opens with. */
val LessonPlayerState.lessonStepIds: List<String>
    get() = steps.keys.filterNot { it == LESSON_MAP_STEP_ID || it in openerIds }
