package com.zoonk.android.feature.plan

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PlanChangeOperationsInner
import com.zoonk.api.models.PlanFocusPart
import com.zoonk.api.models.PlanOperation
import com.zoonk.api.models.PlanOperationAddLightWeek
import com.zoonk.api.models.PlanOperationFitLessons
import com.zoonk.api.models.PlanOperationFocusAreas
import com.zoonk.api.models.PlanOperationMoveWeeklyEvent
import com.zoonk.api.models.PlanOperationOutput
import com.zoonk.api.models.PlanOperationReduceAreas
import com.zoonk.api.models.PlanOperationRestoreActivities
import com.zoonk.api.models.PlanOperationRestoreAreas
import com.zoonk.api.models.PlanOperationSetAim
import com.zoonk.api.models.PlanOperationSetAreaStart
import com.zoonk.api.models.PlanOperationSetBaseChoices
import com.zoonk.api.models.PlanOperationSetBaseChoicesChoicesInner
import com.zoonk.api.models.PlanOperationSetDailyMinutes
import com.zoonk.api.models.PlanOperationSetDifficultyBias
import com.zoonk.api.models.PlanOperationSetExtras
import com.zoonk.api.models.PlanOperationSetFullCourse
import com.zoonk.api.models.PlanOperationSetLanguageFocus
import com.zoonk.api.models.PlanOperationSetPracticeBias
import com.zoonk.api.models.PlanOperationSetTargetDate
import com.zoonk.api.models.PlanOperationSetWeekdayMinutes
import com.zoonk.api.models.PlanOperationSetWrittenCadence
import com.zoonk.api.models.PlanOperationSkipActivities
import com.zoonk.api.models.PlanOperationSkipAreas
import kotlinx.datetime.toKotlinLocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import java.time.LocalDate

/**
 * A plan operation: what an edit asks for and what a saved change did, read from its JSON by
 * `kind` (the generated unions take one class per kind). A kind this app doesn't know reads as
 * [Unknown], which says only that the plan changed.
 */
sealed interface PlanOp {
    data class DailyMinutes(
        val minutes: Int,
    ) : PlanOp

    /** Sunday is 0. */
    data class WeekdayMinutes(
        val weekdays: List<Int>,
        val minutes: Int,
    ) : PlanOp

    data class LightWeek(
        val startDate: LocalDate,
    ) : PlanOp

    data class MoveWeeklyEvent(
        val from: LocalDate,
        val to: LocalDate,
    ) : PlanOp

    /** Null is no date: study everything at the learner's pace. */
    data class TargetDate(
        val date: LocalDate?,
    ) : PlanOp

    data class FocusAreas(
        val areas: List<String>,
        val parts: List<FocusPart> = emptyList(),
    ) : PlanOp

    data class ReduceAreas(
        val areas: List<String>,
    ) : PlanOp

    data class SkipAreas(
        val areas: List<String>,
    ) : PlanOp

    data class RestoreAreas(
        val areas: List<String>,
    ) : PlanOp

    data class AreaStart(
        val areas: List<String>,
        val pastBasics: Boolean,
    ) : PlanOp

    data class SkipActivities(
        val activities: List<String>,
    ) : PlanOp

    data class RestoreActivities(
        val activities: List<String>,
    ) : PlanOp

    /** `moreExplanation`, `balanced` or `morePractice`. */
    data class PracticeBias(
        val bias: String,
    ) : PlanOp

    /** `easier`, `standard` or `harder`. */
    data class DifficultyBias(
        val bias: String,
    ) : PlanOp

    /** `weekly`, `biweekly` or `finalWeeks`. */
    data class WrittenCadence(
        val cadence: String,
    ) : PlanOp

    data class FullCourse(
        val fullCourse: Boolean,
    ) : PlanOp

    data class BaseChoices(
        val choices: List<BaseChoice>,
    ) : PlanOp

    data object FitLessons : PlanOp

    data class AddSkills(
        val names: List<String>,
    ) : PlanOp

    data class Tools(
        val tools: List<ToolPick>,
    ) : PlanOp

    data object FollowNotice : PlanOp

    data class NoticeDate(
        val date: LocalDate,
        val estimated: Boolean,
    ) : PlanOp

    data object FitPhaseDates : PlanOp

    data class ExamChoice(
        val group: String,
        val subjects: List<String>,
    ) : PlanOp

    data class Aim(
        val aim: String,
    ) : PlanOp

    data class Audience(
        val audience: String,
    ) : PlanOp

    /** `conversation` or `balanced`: what a language plan practices most. */
    data class LanguageFocus(
        val focus: String,
    ) : PlanOp

    /** The optional exam study the learner asked for, such as exam strategy, by its skills. */
    data class Extras(
        val skillIds: List<String>,
    ) : PlanOp

    data object Unknown : PlanOp

    companion object
}

data class FocusPart(
    val area: String,
    val name: String,
    val skillIds: List<String>,
)

/** [choice] is `deep`, `essential`, `quick` or `skip`. */
data class BaseChoice(
    val skillId: String,
    val choice: String,
)

/** [choice] is `have`, `setup` or `none`; [system] the device a setup is for. */
data class ToolPick(
    val name: String,
    val choice: String,
    val system: String?,
)

val PlanChangeOperationsInner.op: PlanOp
    get() = PlanOp.of(ApiJson.encodeToJsonElement(PlanChangeOperationsInner.serializer(), this).jsonObject)

val PlanOperationOutput.op: PlanOp
    get() = PlanOp.of(ApiJson.encodeToJsonElement(PlanOperationOutput.serializer(), this).jsonObject)

fun PlanOp.Companion.of(json: JsonObject): PlanOp =
    when (json.string("kind")) {
        "setAim" -> {
            PlanOp.Aim(json.string("aim").orEmpty())
        }

        "setAudience" -> {
            PlanOp.Audience(json.string("audience").orEmpty())
        }

        "setLanguageFocus" -> {
            PlanOp.LanguageFocus(json.string("focus").orEmpty())
        }

        "setDailyMinutes" -> {
            PlanOp.DailyMinutes(json.int("minutes"))
        }

        "setWeekdayMinutes" -> {
            PlanOp.WeekdayMinutes(json.ints("weekdays"), json.int("minutes"))
        }

        "addLightWeek" -> {
            PlanOp.LightWeek(json.date("startDate"))
        }

        "moveWeeklyEvent" -> {
            PlanOp.MoveWeeklyEvent(json.date("from"), json.date("to"))
        }

        "setTargetDate" -> {
            PlanOp.TargetDate(json.string("targetDate")?.let(LocalDate::parse))
        }

        "focusAreas" -> {
            PlanOp.FocusAreas(json.strings("areas"), json.objects("parts").map(::focusPart))
        }

        "reduceAreas" -> {
            PlanOp.ReduceAreas(json.strings("areas"))
        }

        "skipAreas" -> {
            PlanOp.SkipAreas(json.strings("areas"))
        }

        "restoreAreas" -> {
            PlanOp.RestoreAreas(json.strings("areas"))
        }

        "setAreaStart" -> {
            PlanOp.AreaStart(json.strings("areas"), json.string("start") == "pastBasics")
        }

        "skipActivities" -> {
            PlanOp.SkipActivities(json.strings("activities"))
        }

        "restoreActivities" -> {
            PlanOp.RestoreActivities(json.strings("activities"))
        }

        "setPracticeBias" -> {
            PlanOp.PracticeBias(json.string("bias").orEmpty())
        }

        "setDifficultyBias" -> {
            PlanOp.DifficultyBias(json.string("bias").orEmpty())
        }

        "setWrittenCadence" -> {
            PlanOp.WrittenCadence(json.string("cadence").orEmpty())
        }

        "setFullCourse" -> {
            PlanOp.FullCourse(json.boolean("fullCourse"))
        }

        "setBaseChoices" -> {
            PlanOp.BaseChoices(
                json.objects("choices").map {
                    BaseChoice(it.string("skillId").orEmpty(), it.string("choice").orEmpty())
                },
            )
        }

        "fitLessons" -> {
            PlanOp.FitLessons
        }

        "addSkills" -> {
            PlanOp.AddSkills(json.objects("skills").mapNotNull { it.string("name") })
        }

        "setTools" -> {
            PlanOp.Tools(json.objects("tools").map(::toolPick))
        }

        "followNotice" -> {
            PlanOp.FollowNotice
        }

        "setNoticeDate" -> {
            PlanOp.NoticeDate(json.date("targetDate"), json.boolean("estimated"))
        }

        "fitPhaseDates" -> {
            PlanOp.FitPhaseDates
        }

        "setExamChoice" -> {
            PlanOp.ExamChoice(json.string("group").orEmpty(), json.strings("subjects"))
        }

        "setExtras" -> {
            PlanOp.Extras(json.strings("skillIds"))
        }

        else -> {
            PlanOp.Unknown
        }
    }

/** The operation as the API takes it in a change or a preview, or null for one only the server makes. */
fun PlanOp.toOperation(): PlanOperation? =
    when (this) {
        is PlanOp.DailyMinutes -> {
            PlanOperation.PlanOperationSetDailyMinutesValue(
                PlanOperationSetDailyMinutes(PlanOperationSetDailyMinutes.Kind.SET_DAILY_MINUTES, minutes.toLong()),
            )
        }

        is PlanOp.WeekdayMinutes -> {
            PlanOperation.PlanOperationSetWeekdayMinutesValue(
                PlanOperationSetWeekdayMinutes(
                    PlanOperationSetWeekdayMinutes.Kind.SET_WEEKDAY_MINUTES,
                    minutes.toLong(),
                    weekdays.map(Int::toLong),
                ),
            )
        }

        is PlanOp.LightWeek -> {
            PlanOperation.PlanOperationAddLightWeekValue(
                PlanOperationAddLightWeek(PlanOperationAddLightWeek.Kind.ADD_LIGHT_WEEK, startDate.toKotlinLocalDate()),
            )
        }

        is PlanOp.MoveWeeklyEvent -> {
            PlanOperation.PlanOperationMoveWeeklyEventValue(
                PlanOperationMoveWeeklyEvent(
                    from = from.toKotlinLocalDate(),
                    kind = PlanOperationMoveWeeklyEvent.Kind.MOVE_WEEKLY_EVENT,
                    to = to.toKotlinLocalDate(),
                ),
            )
        }

        is PlanOp.TargetDate -> {
            PlanOperation.PlanOperationSetTargetDateValue(
                PlanOperationSetTargetDate(PlanOperationSetTargetDate.Kind.SET_TARGET_DATE, date?.toKotlinLocalDate()),
            )
        }

        is PlanOp.FocusAreas -> {
            PlanOperation.PlanOperationFocusAreasValue(
                PlanOperationFocusAreas(
                    areas,
                    PlanOperationFocusAreas.Kind.FOCUS_AREAS,
                    parts.map { PlanFocusPart(area = it.area, name = it.name, skillIds = it.skillIds) }.ifEmpty { null },
                ),
            )
        }

        is PlanOp.SkipAreas -> {
            PlanOperation.PlanOperationSkipAreasValue(PlanOperationSkipAreas(areas, PlanOperationSkipAreas.Kind.SKIP_AREAS))
        }

        is PlanOp.RestoreAreas -> {
            PlanOperation.PlanOperationRestoreAreasValue(PlanOperationRestoreAreas(areas, PlanOperationRestoreAreas.Kind.RESTORE_AREAS))
        }

        is PlanOp.ReduceAreas -> {
            PlanOperation.PlanOperationReduceAreasValue(PlanOperationReduceAreas(areas, PlanOperationReduceAreas.Kind.REDUCE_AREAS))
        }

        is PlanOp.SkipActivities -> {
            PlanOperation.PlanOperationSkipActivitiesValue(
                PlanOperationSkipActivities(activities.map { contractEnum(it) }, PlanOperationSkipActivities.Kind.SKIP_ACTIVITIES),
            )
        }

        is PlanOp.RestoreActivities -> {
            PlanOperation.PlanOperationRestoreActivitiesValue(
                PlanOperationRestoreActivities(
                    activities.map {
                        contractEnum(it)
                    },
                    PlanOperationRestoreActivities.Kind.RESTORE_ACTIVITIES,
                ),
            )
        }

        is PlanOp.PracticeBias -> {
            PlanOperation.PlanOperationSetPracticeBiasValue(
                PlanOperationSetPracticeBias(contractEnum(bias), PlanOperationSetPracticeBias.Kind.SET_PRACTICE_BIAS),
            )
        }

        is PlanOp.DifficultyBias -> {
            PlanOperation.PlanOperationSetDifficultyBiasValue(
                PlanOperationSetDifficultyBias(contractEnum(bias), PlanOperationSetDifficultyBias.Kind.SET_DIFFICULTY_BIAS),
            )
        }

        is PlanOp.WrittenCadence -> {
            PlanOperation.PlanOperationSetWrittenCadenceValue(
                PlanOperationSetWrittenCadence(contractEnum(cadence), PlanOperationSetWrittenCadence.Kind.SET_WRITTEN_CADENCE),
            )
        }

        is PlanOp.FullCourse -> {
            PlanOperation.PlanOperationSetFullCourseValue(
                PlanOperationSetFullCourse(fullCourse, PlanOperationSetFullCourse.Kind.SET_FULL_COURSE),
            )
        }

        is PlanOp.BaseChoices -> {
            PlanOperation.PlanOperationSetBaseChoicesValue(
                PlanOperationSetBaseChoices(
                    choices.map { PlanOperationSetBaseChoicesChoicesInner(contractEnum(it.choice), it.skillId) },
                    PlanOperationSetBaseChoices.Kind.SET_BASE_CHOICES,
                ),
            )
        }

        PlanOp.FitLessons -> {
            PlanOperation.PlanOperationFitLessonsValue(PlanOperationFitLessons(PlanOperationFitLessons.Kind.FIT_LESSONS))
        }

        is PlanOp.AreaStart -> {
            PlanOperation.PlanOperationSetAreaStartValue(
                PlanOperationSetAreaStart(
                    areas,
                    PlanOperationSetAreaStart.Kind.SET_AREA_START,
                    if (pastBasics) PlanOperationSetAreaStart.Start.PAST_BASICS else PlanOperationSetAreaStart.Start.BASICS,
                ),
            )
        }

        is PlanOp.Aim -> {
            PlanOperation.PlanOperationSetAimValue(
                PlanOperationSetAim(contractEnum(aim), PlanOperationSetAim.Kind.SET_AIM),
            )
        }

        is PlanOp.LanguageFocus -> {
            PlanOperation.PlanOperationSetLanguageFocusValue(
                PlanOperationSetLanguageFocus(contractEnum(focus), PlanOperationSetLanguageFocus.Kind.SET_LANGUAGE_FOCUS),
            )
        }

        is PlanOp.Extras -> {
            PlanOperation.PlanOperationSetExtrasValue(
                PlanOperationSetExtras(kind = PlanOperationSetExtras.Kind.SET_EXTRAS, skillIds = skillIds),
            )
        }

        is PlanOp.AddSkills, is PlanOp.Tools, PlanOp.FollowNotice, is PlanOp.NoticeDate, PlanOp.FitPhaseDates, is PlanOp.ExamChoice,
        is PlanOp.Audience, PlanOp.Unknown,
        -> {
            null
        }
    }

private inline fun <reified T> contractEnum(value: String): T = ApiJson.decodeFromJsonElement(JsonPrimitive(value))

private fun focusPart(json: JsonObject) = FocusPart(json.string("area").orEmpty(), json.string("name").orEmpty(), json.strings("skillIds"))

private fun toolPick(json: JsonObject) = ToolPick(json.string("name").orEmpty(), json.string("choice").orEmpty(), json.string("system"))

private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.contentOrNull

private fun JsonObject.boolean(key: String): Boolean = (this[key] as? JsonPrimitive)?.booleanOrNull == true

private fun JsonObject.int(key: String): Int = (this[key] as? JsonPrimitive)?.intOrNull ?: 0

private fun JsonObject.date(key: String): LocalDate = LocalDate.parse(string(key))

private fun JsonObject.strings(key: String): List<String> =
    (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()

private fun JsonObject.ints(key: String): List<Int> = (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.intOrNull }.orEmpty()

private fun JsonObject.objects(key: String): List<JsonObject> = (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
