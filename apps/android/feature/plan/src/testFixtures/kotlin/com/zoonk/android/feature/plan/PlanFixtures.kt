package com.zoonk.android.feature.plan

import com.zoonk.android.feature.onboarding.DAILY_TIMES
import com.zoonk.android.feature.onboarding.suggestionFor
import com.zoonk.api.ApiJson
import com.zoonk.api.models.GoalProgress
import com.zoonk.api.models.LearnerSummary
import com.zoonk.api.models.Plan
import com.zoonk.api.models.PlanTimeToCover
import com.zoonk.api.models.Syllabus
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
                 "estimate":{"remainingHours":10,"totalHours":12},"examChoices":[],"examDocument":"guide",
                 "fundedMocks":[],"goalId":"$GOAL","phases":[],"planId":"$PLAN_ID","ready":true,
                 "schedule":{"dailyMinutes":20,"dailyTimes":$DAILY_TIMES,"fullCourse":false,"lightWeeks":[],"studyDays":5,
                  "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"shape":{"canDiffer":false,"weekdayDays":[1,2,3,4,5],"weekdays":20,"weekend":null,"weekendDays":[]},"weekdayMinutes":[0,20,20,20,20,20,0]},
                 "steering":{"difficultyBias":"standard","lessonsStudied":0,"practiceBias":"balanced","skippedActivities":[]},
                 "tools":[],"languageAim":null,"week":{"days":[],"endDate":"2026-11-01","startDate":"2026-10-26"},
                 "weekTime":{"studiedMinutes":0,"targetMinutes":100}}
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

internal fun syllabus(): Syllabus =
    ApiJson.decodeFromString(
        """
        {"examDocument":"guide","fromMaterial":false,"goal":{"id":"$GOAL","kind":"learn","title":"Learn Python","displayName":"Learn Python"},
         "kind":"modules","knownTopicsReturn":"practice","lessons":{"done":0,"known":0,"total":0},"sharedExams":[],"subjects":[],
         "topicCount":0,"topicsMapped":true}
        """.trimIndent(),
    )

private const val CHAPTER_DONE = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b01"
internal const val CHAPTER_NEXT = "6f1c2c1e-1b8a-4d8e-9a77-2d8f4b0f1b02"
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
) = """{"chapterId":${id?.let { "\"$it\"" }},"deeper":false,"far":$far,"lessonsDone":$done,"lessonsTotal":$total,
    "nextDate":${nextDate?.let { "\"$it\"" }},"skillId":${skillId?.let { "\"$it\"" }},"skills":[],"state":"$state","testedOut":false,
    "title":"$title","writing":$writing}"""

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
) = """{"chapterCount":${chapters.size},"chapters":[${chapters.joinToString(",")}],"checkpoint":$checkpoint,"startDate":"$start",
    "endDate":"$end","hours":10,"index":$index,"kind":"learn","lessonsDone":$done,"lessonsTotal":$total,"mocks":$mocks,
    "name":"$name","notPlannedReason":${if (state == "leftOut") "\"time\"" else "null"},"state":"$state"}"""

/** Tomorrow's lesson, finished today: the week shows it on the day it was done. */
private const val AHEAD_LESSON =
    """{"chapterId":null,"id":null,"kind":"lesson","lessonId":null,"lessons":1,"minutes":6,"requiresPlus":false,""" +
        """"scheduledFor":"2026-10-29","skillId":null,"status":"done","title":"Dictionaries","writing":false}"""

/** A day of the week as Today and the Plan both read it. */
internal fun studyDay(
    date: String,
    kind: String = "study",
    goalMinutes: Int = 20,
    minutes: Int = 0,
    completed: Int = 0,
    total: Int = 0,
    hitGoal: Boolean = false,
    isToday: Boolean = false,
) = """{"completed":$completed,"date":"$date","goalMinutes":$goalMinutes,"hitGoal":$hitGoal,"isToday":$isToday,"kind":"$kind",""" +
    """"minutes":$minutes,"studied":${minutes > 0},"total":$total}"""

/** A learn goal three weeks into four phases: the second one open, its next chapter half done, a day behind. */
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
            """{"locked":false,"planItemId":"$CHECKPOINT_ITEM","state":"done","when":"date","date":"2026-10-14"}""",
        )},
          ${phase(
            1,
            "Data structures",
            "current",
            "2026-10-15",
            "2026-11-10",
            3,
            12,
            listOf(
                chapter(CHAPTER_DONE, "Lists", "done", 4, 4),
                chapter(CHAPTER_NEXT, "Dictionaries", "current", 2, 5, nextDate = "2026-10-28"),
                chapter(CHAPTER_LATER, "Sets and tuples", "upcoming", 0, 3, nextDate = "2026-11-03"),
                chapter(null, "", "upcoming", 0, 0, writing = true),
            ),
            """{"locked":false,"planItemId":null,"state":"upcoming","when":"date","date":"2026-11-10"}""",
        )},
          ${phase(
            2,
            "Web apps",
            "upcoming",
            "2026-11-11",
            "2026-12-20",
            0,
            18,
            listOf(chapter(null, "Flask", "upcoming", 0, 0, writing = true, far = true, nextDate = "2026-11-11", skillId = FAR_SKILL)),
        )},
          ${phase(3, "Projects", "upcoming", "2026-12-21", "2027-01-31", 0, 10)}
        ],
        "currentPhase":1,
        "schedule":{"dailyMinutes":20,"dailyTimes":$DAILY_TIMES,"fullCourse":false,"lightWeeks":[],"studyDays":5,"targetDate":"2027-01-31",
          "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"shape":{"canDiffer":true,"weekdayDays":[1,2,3,4,5],"weekdays":20,"weekend":30,"weekendDays":[0,6]},"weekdayMinutes":[30,20,20,20,20,20,30]},
        "status":{"kind":"behind","days":2,"extraMinutesPerDay":10,"lessons":null},
        "languageAim":null,"week":{"startDate":"2026-10-26","endDate":"2026-11-01","days":[
          {"date":"2026-10-26","items":[],"minutes":20,"state":"done","study":${studyDay(
            "2026-10-26",
            minutes = 21,
            completed = 3,
            total = 3,
            hitGoal = true,
        )}},
          {"date":"2026-10-27","items":[],"minutes":20,"state":"missed","study":${studyDay("2026-10-27")}},
          {"date":"2026-10-28","items":[$AHEAD_LESSON],"minutes":20,"state":"today","study":${studyDay(
            "2026-10-28",
            minutes = 12,
            completed = 1,
            total = 2,
            isToday = true,
        )}},
          {"date":"2026-10-29","items":[],"minutes":20,"state":"upcoming","study":${studyDay("2026-10-29")}},
          {"date":"2026-10-30","items":[],"minutes":20,"state":"upcoming","study":${studyDay("2026-10-30")}},
          {"date":"2026-10-31","items":[],"minutes":30,"state":"upcoming","study":${studyDay("2026-10-31", goalMinutes = 30)}},
          {"date":"2026-11-01","items":[],"minutes":0,"state":"rest","study":${studyDay("2026-11-01", kind = "rest", goalMinutes = 0)}}]},
        "weekTime":{"studiedMinutes":20,"targetMinutes":130}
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
         "day":null,"homeCountry":null,"goals":[{"courseChapterId":null,"courseId":null,"courseLevel":null,"dailyMinutes":20,"id":"$GOAL","isActive":true,"isSettingUp":false,"kind":"$kind","language":"en","status":"active",
          "targetDate":"2027-01-31","targetDateEstimated":false,"targetLanguage":null,"targetRegion":null,"regionChoices":[],"readingScript":null,"scriptChoices":[],"contentCountry":null,"countryDependent":false,"examCountry":null,"examplesCountry":null,"languageCountry":{"code":"US","name":"United States"},"suggested":[],"title":"$title","displayName":"$title"}],
         "identity":{"expiresAt":1793186000000,"isAnonymous":false,"signedInAt":1761650000000,"userId":"0b6f8f62-58a5-4e0e-8f0e-2f7d0ad0c0a1"},
         "level":null,"missions":null,"nextChangeAt":1793186000000,
         "places":{"certificates":false,"completedLessons":false,"exam":false,"mindMaps":true,"readyMistakes":0,"savedLessons":true,"speaking":false},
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
         "kind":"edited","lessonsSkipped":0,"operations":$operations,"quote":"$quote","seen":false,"source":"learner","status":"$status"
         ${effect?.let { ""","effect":$it""" }.orEmpty()}${if (extra.isEmpty()) "" else ",$extra"}}
        """.trimIndent(),
    )

internal fun effect(fields: String = ""): String = """{"lessonsAdded":0,"lessonsRemoved":0${if (fields.isEmpty()) "" else ",$fields"}}"""

/** A plan whose time a day doesn't cover everything by its date; [extra]'s top-level fields add to it. */
internal fun coveragePlan(
    kind: String = "goal",
    coreFits: Boolean = true,
    timeCovers: Boolean = false,
    fullCourse: Boolean = false,
    areas: String = "[]",
    suggested: String = "null",
): Plan =
    plan(
        """
        "areas":$areas,"suggestedTime":$suggested,
        "feasibility":{"coreFits":$coreFits,"coveredShare":0.6,"deadline":"2027-01-31","deepensMostAsked":false,"fits":false,
         "measure":"$kind","timeCovers":$timeCovers},
        "schedule":{"dailyMinutes":20,"dailyTimes":$DAILY_TIMES,"fullCourse":$fullCourse,"lightWeeks":[],"studyDays":5,"targetDate":"2027-01-31",
         "targetDateEarlierNotice":false,"targetDateEstimated":false,"targetDateNamedMonth":false,"shape":{"canDiffer":false,"weekdayDays":[1,2,3,4,5],"weekdays":20,"weekend":null,"weekendDays":[]},"weekdayMinutes":[0,20,20,20,20,20,0]}
        """.trimIndent(),
    )

/** The time a plan suggests while the learner studies less: one that covers everything, and one capped at 4 hours. */
internal const val SUGGESTED_EVERYTHING = """{"kind":"everything","minutes":105}"""
internal const val SUGGESTED_FOCUS = """{"kind":"focus","minutes":240}"""

internal fun area(
    name: String,
    focused: Boolean = false,
    partOf: String? = null,
) = """{"colorKey":"general","focusPart":null,"focused":$focused,"name":"$name","partOf":${partOf?.let { "\"$it\"" }},"pastBasics":false,
    "reduced":false,"skillCount":4,"skipped":false}"""

internal fun timeToCover(
    recommended: Long? = 45,
    focus: Long? = null,
    fittingDate: String? = null,
    ready: Boolean = true,
): PlanTimeToCover =
    PlanTimeToCover(
        fittingDate = fittingDate?.let(kotlinx.datetime.LocalDate::parse),
        most = null,
        ready = ready,
        recommendedMinutes = recommended,
        suggested = suggestionFor(recommended, focus).takeIf { ready },
        targetDate = kotlinx.datetime.LocalDate.parse("2027-01-31"),
        targetDateNamedMonth = false,
    )
