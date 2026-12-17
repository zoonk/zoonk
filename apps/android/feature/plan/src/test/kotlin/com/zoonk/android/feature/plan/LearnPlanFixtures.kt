package com.zoonk.android.feature.plan

import com.zoonk.api.models.Plan

private const val CHAPTER_DONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01"

const val CHAPTER_NEXT = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02"

const val CHAPTER_LATER = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b03"

private const val CHECKPOINT_ITEM = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c01"

const val FAR_SKILL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1e01"

/** A learn goal in its second phase with four known lessons and eight studied. */
fun learnPlan(): Plan =
    plan(
        """
        "phases":[
          ${phase(
            0,
            "Python basics",
            "done",
            "2026-10-01",
            "2026-10-14",
            6,
            6,
            listOf(chapter(CHAPTER_DONE, "Variables and types", "done", 6, 6)),
            """{"locked":false,"planItemId":"$CHECKPOINT_ITEM","startable":false,"state":"done","when":"date","date":"2026-10-14"}""",
            share = 0.13,
        )},
          ${phase(
            1,
            "Data structures",
            "current",
            "2026-10-15",
            "2026-11-10",
            6,
            19,
            listOf(
                chapter(CHAPTER_DONE, "Lists", "done", 4, 4, cells = List(4) { "known" }),
                chapter(
                    CHAPTER_NEXT,
                    "Dictionaries",
                    "current",
                    2,
                    5,
                    nextDate = "2026-10-28",
                    cells = listOf("done", "done", "next", "todo", "todo"),
                ),
                chapter(CHAPTER_LATER, "Sets and tuples", "upcoming", 0, 3, nextDate = "2026-11-03"),
                chapter("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b04", "Stacks and queues", "upcoming", 0, 3),
                chapter("6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b05", "Trees", "upcoming", 0, 4),
                chapter(null, "", "upcoming", 0, 0, writing = true),
            ),
            """{"locked":false,"planItemId":"$CHECKPOINT_NEXT_ITEM","startable":false,"state":"upcoming","when":"date","date":"2026-11-10"}""",
            share = 0.41,
        )},
          ${phase(
            2,
            "Web apps",
            "upcoming",
            "2026-11-11",
            "2026-12-20",
            0,
            11,
            listOf(chapter(null, "Flask", "upcoming", 0, 0, writing = true, far = true, nextDate = "2026-11-11", skillId = FAR_SKILL)),
            share = 0.24,
        )},
          ${phase(3, "Projects", "upcoming", "2026-12-21", "2027-01-31", 0, 10, share = 0.22)}
        ],
        "currentPhase":1,
        "numbers":{"known":4,"studied":8,"total":46}
        """.trimIndent(),
    )
