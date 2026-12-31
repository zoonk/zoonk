package com.zoonk.android.feature.stages

import com.zoonk.api.models.Plan

private const val CHAPTER_DONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01"

const val CHAPTER_NEXT = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02"

const val CHAPTER_LATER = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b03"

private const val CHECKPOINT_ITEM = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c01"

const val FAR_SKILL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1e01"

private fun fight(
    planItemId: String,
    state: String,
    stage: Int,
) = """{"kind":"trickster","planItemId":"$planItemId","state":"$state","stopKey":"boss:$stage"}"""

/** A learn goal in its second stage with four known lessons and eight studied. */
fun learnPlan(): Plan {
    val basics = chapter(CHAPTER_DONE, "Variables and types", "done", 6, 6)
    val structures =
        listOf(
            chapter(CHAPTER_DONE, "Lists", "done", 4, 4, cells = List(4) { "known" }),
            chapter(CHAPTER_NEXT, "Dictionaries", "current", 2, 5, cells = listOf("done", "done", "next", "todo", "todo")),
            chapter(CHAPTER_LATER, "Sets and tuples", "upcoming", 0, 3),
            chapter("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b04", "Stacks and queues", "upcoming", 0, 3),
            chapter("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b05", "Trees", "upcoming", 0, 4),
            chapter(null, "", "upcoming", 0, 0, writing = true),
        )
    val web = chapter(null, "Flask", "upcoming", 0, 11, writing = true, far = true, skillId = FAR_SKILL)
    val stages =
        listOf(
            stage(1, "done", 6, 6, listOf(basics), fight(CHECKPOINT_ITEM, "done", 1)),
            stage(2, "current", 6, 19, structures, fight(CHECKPOINT_NEXT_ITEM, "todo", 2)),
            stage(3, "upcoming", 0, 11, listOf(web)),
            stage(4, "upcoming", 0, 10),
        )

    return plan(""""stages":[${stages.joinToString(",")}],"numbers":{"known":4,"studied":8,"total":46}""")
}
