package com.zoonk.android.feature.plan

import com.zoonk.api.ApiJson
import com.zoonk.api.models.PathPlanOperation
import com.zoonk.api.models.PathPlanOperationAddMockTurns
import com.zoonk.api.models.PathPlanOperationFocusAreas
import com.zoonk.api.models.PathPlanOperationOutput
import com.zoonk.api.models.PathPlanOperationReduceAreas
import com.zoonk.api.models.PathPlanOperationRemoveMockTurns
import com.zoonk.api.models.PathPlanOperationRestoreActivities
import com.zoonk.api.models.PathPlanOperationRestoreAreas
import com.zoonk.api.models.PathPlanOperationSetAim
import com.zoonk.api.models.PathPlanOperationSetAreaStart
import com.zoonk.api.models.PathPlanOperationSetBaseChoices
import com.zoonk.api.models.PathPlanOperationSetBaseChoicesChoicesInner
import com.zoonk.api.models.PathPlanOperationSetDifficultyBias
import com.zoonk.api.models.PathPlanOperationSetExtras
import com.zoonk.api.models.PathPlanOperationSetFullCourse
import com.zoonk.api.models.PathPlanOperationSetLanguageFocus
import com.zoonk.api.models.PathPlanOperationSetMockCadence
import com.zoonk.api.models.PathPlanOperationSetPractice
import com.zoonk.api.models.PathPlanOperationSetReview
import com.zoonk.api.models.PathPlanOperationSetTargetDate
import com.zoonk.api.models.PathPlanOperationSetWrittenCadence
import com.zoonk.api.models.PathPlanOperationSkipActivities
import com.zoonk.api.models.PathPlanOperationSkipAreas
import com.zoonk.api.models.PlanFocusPart
import com.zoonk.api.models.PlanSteeringMocksTurnsInner
import kotlinx.datetime.toKotlinLocalDate
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import java.time.LocalDate

/**
 * A plan operation: what an edit asks for and what a saved change did, read from its JSON by
 * `kind` (the generated unions take one class per kind). A kind this app doesn't know reads as
 * [Unknown], which says only that the plan changed.
 */
sealed interface PlanOp {
    /** An exam's date. */
    data class TargetDate(
        val date: LocalDate,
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

    data class Practice(
        val amount: String,
        val until: LocalDate? = null,
    ) : PlanOp

    data class Review(
        val off: Boolean,
        val until: LocalDate?,
    ) : PlanOp

    data class MockCadence(
        val cadence: String,
    ) : PlanOp

    data class AddMockTurns(
        val turns: List<PlanSteeringMocksTurnsInner>,
    ) : PlanOp

    /** The days of the dated mock exams a change takes out. */
    data class RemoveMockTurns(
        val froms: List<LocalDate>,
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

val PathPlanOperationOutput.op: PlanOp
    get() = PlanOp.of(ApiJson.encodeToJsonElement(PathPlanOperationOutput.serializer(), this).jsonObject)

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

        "setTargetDate" -> {
            json.string("targetDate")?.let { PlanOp.TargetDate(LocalDate.parse(it)) } ?: PlanOp.Unknown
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

        "setPractice" -> {
            PlanOp.Practice(json.string("amount").orEmpty(), json.string("until")?.let(LocalDate::parse))
        }

        "setReview" -> {
            PlanOp.Review(json.boolean("off"), json.string("until")?.let(LocalDate::parse))
        }

        "setMockCadence" -> {
            PlanOp.MockCadence(json.string("cadence").orEmpty())
        }

        "addMockTurns" -> {
            PlanOp.AddMockTurns(json.objects("turns").map { ApiJson.decodeFromJsonElement(it) })
        }

        "removeMockTurns" -> {
            PlanOp.RemoveMockTurns(json.strings("froms").map(LocalDate::parse))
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
fun PlanOp.toOperation(): PathPlanOperation? =
    when (this) {
        is PlanOp.TargetDate -> {
            PathPlanOperation.PathPlanOperationSetTargetDateValue(
                PathPlanOperationSetTargetDate(PathPlanOperationSetTargetDate.Kind.SET_TARGET_DATE, date.toKotlinLocalDate()),
            )
        }

        is PlanOp.FocusAreas -> {
            PathPlanOperation.PathPlanOperationFocusAreasValue(
                PathPlanOperationFocusAreas(
                    areas,
                    PathPlanOperationFocusAreas.Kind.FOCUS_AREAS,
                    parts.map { PlanFocusPart(area = it.area, name = it.name, skillIds = it.skillIds) }.ifEmpty { null },
                ),
            )
        }

        is PlanOp.SkipAreas -> {
            PathPlanOperation.PathPlanOperationSkipAreasValue(PathPlanOperationSkipAreas(areas, PathPlanOperationSkipAreas.Kind.SKIP_AREAS))
        }

        is PlanOp.RestoreAreas -> {
            PathPlanOperation.PathPlanOperationRestoreAreasValue(
                PathPlanOperationRestoreAreas(areas, PathPlanOperationRestoreAreas.Kind.RESTORE_AREAS),
            )
        }

        is PlanOp.ReduceAreas -> {
            PathPlanOperation.PathPlanOperationReduceAreasValue(
                PathPlanOperationReduceAreas(areas, PathPlanOperationReduceAreas.Kind.REDUCE_AREAS),
            )
        }

        is PlanOp.SkipActivities -> {
            PathPlanOperation.PathPlanOperationSkipActivitiesValue(
                PathPlanOperationSkipActivities(activities.map { contractEnum(it) }, PathPlanOperationSkipActivities.Kind.SKIP_ACTIVITIES),
            )
        }

        is PlanOp.RestoreActivities -> {
            PathPlanOperation.PathPlanOperationRestoreActivitiesValue(
                PathPlanOperationRestoreActivities(
                    activities.map {
                        contractEnum(it)
                    },
                    PathPlanOperationRestoreActivities.Kind.RESTORE_ACTIVITIES,
                ),
            )
        }

        is PlanOp.Practice -> {
            PathPlanOperation.PathPlanOperationSetPracticeValue(
                PathPlanOperationSetPractice(
                    contractEnum(amount),
                    PathPlanOperationSetPractice.Kind.SET_PRACTICE,
                    until?.toKotlinLocalDate(),
                ),
            )
        }

        is PlanOp.Review -> {
            PathPlanOperation.PathPlanOperationSetReviewValue(
                PathPlanOperationSetReview(PathPlanOperationSetReview.Kind.SET_REVIEW, off, until?.toKotlinLocalDate()),
            )
        }

        is PlanOp.MockCadence -> {
            PathPlanOperation.PathPlanOperationSetMockCadenceValue(
                PathPlanOperationSetMockCadence(contractEnum(cadence), PathPlanOperationSetMockCadence.Kind.SET_MOCK_CADENCE),
            )
        }

        is PlanOp.AddMockTurns -> {
            PathPlanOperation.PathPlanOperationAddMockTurnsValue(
                PathPlanOperationAddMockTurns(PathPlanOperationAddMockTurns.Kind.ADD_MOCK_TURNS, turns),
            )
        }

        is PlanOp.RemoveMockTurns -> {
            PathPlanOperation.PathPlanOperationRemoveMockTurnsValue(
                PathPlanOperationRemoveMockTurns(
                    froms.map { it.toKotlinLocalDate() },
                    PathPlanOperationRemoveMockTurns.Kind.REMOVE_MOCK_TURNS,
                ),
            )
        }

        is PlanOp.DifficultyBias -> {
            PathPlanOperation.PathPlanOperationSetDifficultyBiasValue(
                PathPlanOperationSetDifficultyBias(contractEnum(bias), PathPlanOperationSetDifficultyBias.Kind.SET_DIFFICULTY_BIAS),
            )
        }

        is PlanOp.WrittenCadence -> {
            PathPlanOperation.PathPlanOperationSetWrittenCadenceValue(
                PathPlanOperationSetWrittenCadence(contractEnum(cadence), PathPlanOperationSetWrittenCadence.Kind.SET_WRITTEN_CADENCE),
            )
        }

        is PlanOp.FullCourse -> {
            PathPlanOperation.PathPlanOperationSetFullCourseValue(
                PathPlanOperationSetFullCourse(fullCourse, PathPlanOperationSetFullCourse.Kind.SET_FULL_COURSE),
            )
        }

        is PlanOp.BaseChoices -> {
            PathPlanOperation.PathPlanOperationSetBaseChoicesValue(
                PathPlanOperationSetBaseChoices(
                    choices.map { PathPlanOperationSetBaseChoicesChoicesInner(contractEnum(it.choice), it.skillId) },
                    PathPlanOperationSetBaseChoices.Kind.SET_BASE_CHOICES,
                ),
            )
        }

        is PlanOp.AreaStart -> {
            PathPlanOperation.PathPlanOperationSetAreaStartValue(
                PathPlanOperationSetAreaStart(
                    areas,
                    PathPlanOperationSetAreaStart.Kind.SET_AREA_START,
                    if (pastBasics) PathPlanOperationSetAreaStart.Start.PAST_BASICS else PathPlanOperationSetAreaStart.Start.BASICS,
                ),
            )
        }

        is PlanOp.Aim -> {
            PathPlanOperation.PathPlanOperationSetAimValue(
                PathPlanOperationSetAim(contractEnum(aim), PathPlanOperationSetAim.Kind.SET_AIM),
            )
        }

        is PlanOp.LanguageFocus -> {
            PathPlanOperation.PathPlanOperationSetLanguageFocusValue(
                PathPlanOperationSetLanguageFocus(contractEnum(focus), PathPlanOperationSetLanguageFocus.Kind.SET_LANGUAGE_FOCUS),
            )
        }

        is PlanOp.Extras -> {
            PathPlanOperation.PathPlanOperationSetExtrasValue(
                PathPlanOperationSetExtras(kind = PathPlanOperationSetExtras.Kind.SET_EXTRAS, skillIds = skillIds),
            )
        }

        is PlanOp.AddSkills, is PlanOp.Tools, PlanOp.FollowNotice, is PlanOp.NoticeDate, is PlanOp.ExamChoice,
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

private fun JsonObject.date(key: String): LocalDate = LocalDate.parse(string(key))

private fun JsonObject.strings(key: String): List<String> =
    (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.contentOrNull }.orEmpty()

private fun JsonObject.objects(key: String): List<JsonObject> = (this[key] as? JsonArray)?.mapNotNull { it as? JsonObject }.orEmpty()
