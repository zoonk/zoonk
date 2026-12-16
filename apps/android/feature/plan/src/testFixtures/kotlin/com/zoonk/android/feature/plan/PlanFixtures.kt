package com.zoonk.android.feature.plan

import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.PathSyllabus
import com.zoonk.api.models.Plan
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject

const val GOAL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a01"
internal const val PLAN_ID = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1a02"

/** The fewest fields a plan reads with; [extra]'s top-level fields replace or add to them. */
fun plan(extra: String = ""): Plan {
    val base =
        ApiJson
            .parseToJsonElement(
                """
                {"access":{"mocksRequirePlus":false},"areas":[],"changes":[],
                 "examChoices":[],"examDocument":"guide",
                 "goalId":"$GOAL","phases":[],"planId":"$PLAN_ID","ready":true,
                 "steering":{"difficultyBias":"standard","lessonsStudied":0,"practice":{"amount":"usual","until":null},
                 "review":{"off":false,"until":null},"mocks":null,"skippedActivities":[]},
                 "tools":[],"languageAim":null,
                 "challengesLeft":0,"examDate":null,"keepsStudying":false,"next":null,"state":null,
                 "numbers":{"known":0,"studied":0,"total":0},
                 "pendingRedos":[]}
                """.trimIndent(),
            ).jsonObject
    val fields = if (extra.isEmpty()) emptyMap() else ApiJson.parseToJsonElement("{$extra}").jsonObject
    return ApiJson.decodeFromJsonElement<Plan>(JsonObject(base + fields))
}

internal fun progress(
    mocks: String = """{"kind":"weeklyChallenges","taken":1,"value":0.6}""",
    rule: String = "solid",
    fading: Int = 2,
): GoalProgress =
    ApiJson.decodeFromString(
        """
        {"goal":{"id":"$GOAL","kind":"learn","targetDate":null,"title":"Learn Python","displayName":"Learn Python"},"mistakes":{"open":0},
         "stillNeeded":{"areas":[],"left":12,"minutes":240,"rule":"$rule"},
         "preparation":{"areas":[],"goalId":"$GOAL","sections":[],"stage":"building","value":0.42,"weekGain":0.03,
          "skills":{"fading":$fading,"learning":3,"mastered":1,"new":10,"solid":2,"total":18},
          "components":{"coverage":{"heaviest":{"studiedSkills":2,"totalSkills":5,"value":0.4},"studiedSkills":6,"totalSkills":18,"value":0.33},
           "mastery":{"answered":20,"correct":15,"evidence":0.5,"supported":0.7,"value":0.75},
           "mocks":$mocks,
           "retention":{"studiedSkills":6,"value":0.8}}}}
        """.trimIndent(),
    )

internal fun syllabus(): PathSyllabus =
    ApiJson.decodeFromString(
        """
        {"examDocument":"guide","fromMaterial":false,"goal":{"id":"$GOAL","kind":"learn","title":"Learn Python","displayName":"Learn Python"},
         "kind":"modules","knownTopicsReturn":"practice","lessons":{"done":0,"known":0,"total":0},"sharedExams":[],"subjects":[],
         "topicCount":0,"topicsMapped":true}
        """.trimIndent(),
    )

private const val CHAPTER_DONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01"
internal const val CHAPTER_NEXT = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02"
internal const val CHECKPOINT_NEXT_ITEM = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c02"

internal const val CHAPTER_LATER = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b03"
private const val CHECKPOINT_ITEM = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1c01"
internal const val FAR_SKILL = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1e01"

fun chapter(
    id: String?,
    title: String,
    state: String,
    done: Int,
    total: Int,
    writing: Boolean = false,
    far: Boolean = false,
    nextDate: String? = null,
    skillId: String? = null,
    cells: List<String>? = null,
) = """{"cells":${cells?.joinToString(
    ",",
    "[",
    "]",
) { "\"$it\"" }},"chapterId":${id?.let { "\"$it\"" }},"deeper":false,"far":$far,"lessonsDone":$done,"lessonsTotal":$total,
    "nextDate":${nextDate?.let { "\"$it\"" }},"skillId":${skillId?.let { "\"$it\"" }},"skills":[],"state":"$state","testedOut":${!cells
    .isNullOrEmpty() && cells.all { it == "known" }},
    "title":"$title","writing":$writing,"unitCall":null}"""

fun phase(
    index: Int,
    name: String,
    state: String,
    start: String,
    end: String,
    done: Int,
    total: Int,
    chapters: List<String> = emptyList(),
    checkpoint: String? = null,
    mocks: String = """{"count":0}""",
    share: Double = 0.25,
) = """{"chapterCount":${chapters.size},"chapters":[${chapters.joinToString(",")}],"checkpoint":$checkpoint,"startDate":"$start",
    "endDate":"$end","hours":10,"index":$index,"kind":"learn","lessonShare":$share,"lessonsDone":$done,"lessonsTotal":$total,"mocks":$mocks,
    "name":"$name","state":"$state"}"""

/** A learn goal in its second phase with four known lessons and eight studied. */
internal fun learnPlan(): Plan =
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

fun learnerSummary(
    kind: String = "learn",
    title: String = "Learn Python",
): LearnerSummary =
    ApiJson.decodeFromString(
        """
        {"account":{"email":"ana@zoonk.test","image":null,"name":"Ana"},"activeGoalId":"$GOAL",
         "analytics":{"disabled":false,"goal":null,"plan":"free","usageDataSharing":null,"shareUsageData":null,"username":null},
         "buddy":{"beltColor":"white","energy":null,"glasses":"round","kind":"zu","name":null,"studiedToday":false},
         "homeCountry":null,"goals":[{"courseChapterId":null,"courseId":null,"courseLevel":null,"id":"$GOAL","isActive":true,"isSettingUp":false,"kind":"$kind","language":"en","status":"active",
          "examDate":null,"targetLanguage":null,"targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"title":"$title","displayName":"$title"}],
         "identity":{"expiresAt":1793186000000,"isAnonymous":false,"signedInAt":1761650000000,"userId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c0a1"},
         "level":null,"missions":null,"nextChangeAt":1793186000000,
         "places":{"certificates":false,"exam":false,"lessons":true,"mindMaps":true,"readyMistakes":0,"speaking":false},
         "readAt":1761650000000,"tier":"free","timeZone":null,"today":null,"waitingGoals":[]}
        """.trimIndent(),
    )

internal const val CHANGE_ID = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1d01"

/** The quote a change's card shows; an accept sends it back. */
internal const val SHOWN_QUOTE = "quote-shown"

/** A saved change; [effect] and [extra] are raw JSON fields. */
internal fun planChange(
    operations: String = "[]",
    status: String = "applied",
    effect: String? = null,
    extra: String = "",
    createdAt: String = "2026-10-28T12:00:00Z",
    id: String = CHANGE_ID,
    quote: String = SHOWN_QUOTE,
): com.zoonk.api.models.PlanChange =
    ApiJson.decodeFromString(
        """
        {"canApply":true,"canUndo":true,"createdAt":"$createdAt","examDocument":"notice","id":"$id",
         "kind":"edited","lessonsKnown":0,"operations":$operations,"quote":"$quote","source":"learner","status":"$status"
         ${effect?.let { ""","effect":$it""" }.orEmpty()}${if (extra.isEmpty()) "" else ",$extra"}}
        """.trimIndent(),
    )

internal fun effect(
    added: Int = 0,
    removed: Int = 0,
    topics: List<String> = emptyList(),
): String = """{"lessonsAdded":$added,"lessonsRemoved":$removed,"topics":[${topics.joinToString(",") { "\"$it\"" }}]}"""

internal fun area(
    name: String,
    focused: Boolean = false,
    partOf: String? = null,
) = """{"colorKey":"general","focusPart":null,"focused":$focused,"name":"$name","partOf":${partOf?.let { "\"$it\"" }},"pastBasics":false,
    "reduced":false,"skillCount":4,"skipped":false}"""

internal fun pathPlanChange(
    createdAt: String = "2026-10-28T12:00:00Z",
    id: String = CHANGE_ID,
): com.zoonk.api.models.PathPlanChange =
    ApiJson.decodeFromString(
        """{"canApply":false,"canUndo":true,"createdAt":"$createdAt","id":"$id","kind":"edited","lessonsKnown":0,
           "operations":[],"quote":null,"reason":null,"source":"learner","status":"applied"}""",
    )
