package com.zoonk.android.feature.story

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.scale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.zoonk.android.R
import com.zoonk.android.feature.missions.MissionMark
import com.zoonk.android.feature.missions.missionName
import com.zoonk.android.feature.plan.PathStageBar
import com.zoonk.android.feature.plan.PathStageBarSize
import com.zoonk.android.feature.plan.PathStageView
import com.zoonk.android.feature.plan.lessonsToStageEnd
import com.zoonk.android.feature.plan.pathStageWords
import com.zoonk.android.feature.plan.stageName
import com.zoonk.android.feature.session.toDayMission
import com.zoonk.android.ui.characters.ActReaction
import com.zoonk.android.ui.characters.BuddyAct
import com.zoonk.android.ui.characters.BuddyActor
import com.zoonk.android.ui.characters.BuddyExpression
import com.zoonk.android.ui.characters.BuddyGlasses
import com.zoonk.android.ui.characters.BuddyGlassesMark
import com.zoonk.android.ui.characters.BuddyStage
import com.zoonk.android.ui.components.AnswerMark
import com.zoonk.android.ui.components.AnswerMarks
import com.zoonk.android.ui.components.BatterySize
import com.zoonk.android.ui.components.Belt
import com.zoonk.android.ui.components.BrainPowerCount
import com.zoonk.android.ui.components.EnergyBattery
import com.zoonk.android.ui.components.FixedMarks
import com.zoonk.android.ui.components.LevelBelt
import com.zoonk.android.ui.components.StageLabel
import com.zoonk.android.ui.components.StageObject
import com.zoonk.android.ui.components.StageReadout
import com.zoonk.android.ui.components.StageReadouts
import com.zoonk.android.ui.components.StageText
import com.zoonk.android.ui.components.StageTitle
import com.zoonk.android.ui.components.celebrates
import com.zoonk.android.ui.components.stageFigure
import com.zoonk.android.ui.components.stageIsShort
import com.zoonk.android.ui.components.stageIsWide
import com.zoonk.android.ui.components.stageSize
import com.zoonk.android.ui.components.startBrainPower
import com.zoonk.android.ui.format.currentLocale
import com.zoonk.android.ui.format.formatList
import com.zoonk.android.ui.format.formatNumber
import com.zoonk.android.ui.format.formatPercent
import com.zoonk.android.ui.theme.ZoonkMotion
import com.zoonk.android.ui.theme.withTabularFigures
import com.zoonk.android.ui.theme.zoonk
import com.zoonk.api.models.StudyMission

@Composable
internal fun storyBuddySize(): Dp = if (stageIsShort()) 112.dp else 224.dp

@Composable
internal fun ColumnScope.DoneScreen(
    beat: StoryBeat.Done,
    buddy: MomentBuddy,
    testedOut: Boolean,
    arrives: Boolean,
) {
    val stage = beat.stage
    if (stage != null && beat.movedStage && !testedOut) {
        PathStageLessonDone(stage, beat.stageBefore, beat.brainPower)
        return
    }
    StageObject {
        BuddyActor(
            buddy.look,
            Modifier.size(storyBuddySize()),
            expression = BuddyExpression.Happy,
            reaction = ActReaction(BuddyAct.Cheer, 0).takeIf { arrives },
        )
    }
    StageTitle(doneTitle(beat.task, testedOut))
    val answers = beat.mistakesFixed > 0 || beat.netScore != null || beat.total > 0
    StageReadouts(listOf(beat.brainPower > 0, answers).count { it }) {
        if (beat.brainPower > 0) StageBrainPower(beat.brainPower)
        AnswersReadout(beat)
    }
}

/** Main's `PathStageLessonDone`: a lesson's part of its stage filling, and how far that leaves the stage's end. */
@Composable
private fun PathStageLessonDone(
    stage: PathStageView,
    before: Int,
    brainPower: Long,
) {
    val words = pathStageWords(stage)
    StageObject {
        Column(
            Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(if (stageIsShort()) 12.dp else 24.dp),
        ) {
            Text(
                stageName(stage.number),
                Modifier.clearAndSetSemantics { contentDescription = words },
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = if (stageIsWide()) MaterialTheme.typography.bodyLarge else MaterialTheme.typography.bodyMedium,
            )
            PathStageBar(stage, size = PathStageBarSize.Story, before = before)
        }
    }
    StageTitle(if (stage.lessonsDone < stage.lessonsTotal) lessonsToStageEnd(stage) else stringResource(R.string.player_lesson_complete))
    if (brainPower > 0) {
        StageReadouts(1) {
            StageReadout(stringResource(R.string.missions_brain_power), compact = true) {
                BrainPowerCount(
                    brainPower,
                    MaterialTheme.typography.headlineSmall.let {
                        if (stageIsWide()) it.copy(fontSize = 32.sp, lineHeight = 36.sp) else it
                    },
                )
            }
        }
    }
}

@Composable
private fun doneTitle(
    task: StoryTask,
    testedOut: Boolean,
): String =
    stringResource(
        when (task) {
            StoryTask.Learn -> if (testedOut) R.string.player_already_knew else R.string.player_lesson_complete
            StoryTask.Review -> R.string.story_review_complete
            StoryTask.Practice -> R.string.story_practice_complete
            StoryTask.Produce -> R.string.story_writing_complete
            StoryTask.Checkpoint -> R.string.player_challenge_complete
        },
    )

@Composable
fun StageBrainPower(points: Long) {
    StageReadout(stringResource(R.string.missions_brain_power)) { BrainPowerCount(points) }
}

@Composable
private fun AnswersReadout(beat: StoryBeat.Done) {
    val locale = currentLocale()
    val figure = stageFigure().withTabularFigures()
    when {
        beat.mistakesFixed > 0 -> {
            StageReadout(pluralStringResource(R.plurals.story_mistakes_fixed, beat.mistakesFixed, beat.mistakesFixed)) {
                FixedMarks(beat.mistakesFixed)
            }
        }

        beat.netScore != null -> {
            StageReadout(stringResource(R.string.story_score)) {
                Text(formatNumber(beat.netScore.toDouble(), locale), style = figure)
            }
        }

        beat.total > 0 -> {
            val marks =
                beat.marks?.takeIf { it.isNotEmpty() } ?: List(beat.total) { if (it < beat.correct) AnswerMark.Right else AnswerMark.Wrong }
            StageReadout(
                pluralStringResource(
                    R.plurals.story_answers_right,
                    beat.total,
                    formatNumber(beat.correct.toDouble(), locale),
                    formatNumber(beat.total.toDouble(), locale),
                ),
            ) { AnswerMarks(marks, delayMillis = ZoonkMotion.BEAT_MILLIS) }
        }
    }
}

@Composable
internal fun ColumnScope.LevelScreen(beat: StoryBeat.Level) {
    StageObject(burst = true) {
        LevelBelt(
            beat.belt,
            beat.level,
            Modifier.widthIn(max = stageSize(short = 192.dp, phone = 300.dp, wide = 416.dp)).fillMaxWidth(),
            marked = true,
        )
    }
    StageTitle(stringResource(R.string.belt_level_words, formatNumber(beat.level.toDouble(), currentLocale())))
    if (beat.brainPower > 0) BrainPowerLabel(beat.brainPower)
}

@Composable
private fun BrainPowerLabel(points: Long) {
    StageLabel {
        Icon(painterResource(R.drawable.ic_neurology), null, Modifier.size(20.dp), tint = MaterialTheme.zoonk.brainText)
        Text(
            stringResource(R.string.story_level_brain_power, formatNumber(points.toDouble(), currentLocale())),
            color = MaterialTheme.zoonk.brainText,
            style = MaterialTheme.typography.titleMedium.withTabularFigures(),
        )
    }
}

/** Drawn like the level beat: the battery, its name, then its share under it. */
@Composable
internal fun ColumnScope.EnergyScreen(
    beat: StoryBeat.Energy,
    arrives: Boolean,
) {
    StageObject {
        EnergyBattery(
            share = (beat.after?.toFloat() ?: beat.reached.toFloat()) / PERCENT,
            modifier = Modifier.widthIn(max = stageSize(short = 96.dp, phone = 176.dp, wide = 224.dp)).fillMaxWidth(),
            size = BatterySize.Object,
            from = if (arrives) beat.before?.toFloat()?.div(PERCENT) else null,
        )
    }
    StageTitle(stringResource(R.string.stats_energy))
    StageLabel {
        Text(
            formatPercent((beat.after ?: beat.reached.toDouble()) / PERCENT, currentLocale()),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.titleMedium.withTabularFigures(),
        )
    }
}

@Composable
internal fun ColumnScope.MissionsScreen(
    beat: StoryBeat.Missions,
    buddy: MomentBuddy,
) {
    val locale = currentLocale()
    val names =
        beat.offered
            .filter { it.kind in beat.completed }
            .mapNotNull { it.toDayMission() }
            .map { missionName(it, buddy.name) }
    StageObject { MissionDiscs(beat, buddy, if (beat.offered.size > ROOMY_MISSIONS) DiscSize.Tight else DiscSize.Roomy) }
    val done = beat.completed.size
    val label =
        when (done) {
            1 -> stringResource(R.string.story_mission_done)
            else -> pluralStringResource(R.plurals.story_missions_done, done, done)
        }
    // Titled by the mission a task completed, as main's; the count is the label under it.
    StageTitle(if (names.isNotEmpty()) formatList(names, locale) else label)
    if (names.isNotEmpty()) {
        StageLabel {
            Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.titleMedium)
        }
    }
}

private enum class DiscSize(
    val disc: Dp,
    val icon: Dp,
) {
    Roomy(64.dp, 28.dp),
    Tight(44.dp, 20.dp),
}

@Composable
private fun MissionDiscs(
    beat: StoryBeat.Missions,
    buddy: MomentBuddy,
    size: DiscSize,
) {
    val arrives = celebrates()
    Row(Modifier.clearAndSetSemantics {}, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        beat.offered.forEachIndexed { index, mission ->
            val done = mission.status == StudyMission.Status.DONE
            val new = done && mission.kind in beat.completed
            val settle = remember { Animatable(if (new && arrives) SETTLE_FROM else 1f) }
            LaunchedEffect(Unit) {
                if (new && arrives) settle.animateTo(1f, tween(SETTLE_MILLIS, index * ZoonkMotion.STAGGER_MILLIS, ZoonkMotion.EaseSpring))
            }
            val brain = MaterialTheme.zoonk.brain
            Box(
                Modifier
                    .size(size.disc)
                    .scale(settle.value)
                    .then(
                        if (new) {
                            Modifier.drawBehind {
                                drawCircle(
                                    brain.copy(alpha = HALO_ALPHA),
                                    radius =
                                        this.size.minDimension / 2 + 8.dp.toPx(),
                                )
                            }
                        } else {
                            Modifier
                        },
                    ).then(
                        if (done) {
                            Modifier.background(brain, CircleShape)
                        } else {
                            Modifier.border(2.dp, brain.copy(alpha = OUTLINE_ALPHA), CircleShape)
                        },
                    ),
                contentAlignment = Alignment.Center,
            ) {
                if (done) {
                    Icon(painterResource(R.drawable.ic_check), null, Modifier.size(size.icon), tint = MaterialTheme.colorScheme.background)
                } else {
                    MissionMark(mission.kind, false, buddy.look)
                }
            }
        }
    }
}

@Composable
internal fun ColumnScope.MilestoneScreen(
    beat: StoryBeat.Milestone,
    buddy: MomentBuddy,
    arrives: Boolean,
    worn: Boolean? = null,
) {
    val belt = beat.belt
    val glasses = beat.glasses
    StageObject(burst = beat.kind != MilestoneKind.Glasses) {
        if (glasses != null && worn != true) {
            BuddyGlassesMark(glasses, Modifier.widthIn(max = 192.dp).fillMaxWidth())
        } else {
            BuddyActor(
                buddy.look.copy(
                    belt = belt ?: buddy.look.belt,
                    glasses = glasses ?: buddy.look.glasses,
                ),
                Modifier.size(storyBuddySize()),
                expression = BuddyExpression.Happy,
                reaction = ActReaction(if (glasses != null) BuddyAct.Proud else BuddyAct.Cheer, ZoonkMotion.BEAT_MILLIS).takeIf { arrives },
            )
        }
    }
    StageTitle(milestoneTitle(beat, belt, glasses, buddy.name))
    if (glasses != null && worn == true) {
        GlassesWorn()
    } else {
        StageText(milestoneDetail(beat, belt, glasses, buddy.name))
    }
}

@Composable
private fun GlassesWorn() {
    StageLabel {
        val success = MaterialTheme.colorScheme.onTertiaryContainer
        Icon(painterResource(R.drawable.ic_check), null, Modifier.size(20.dp), tint = success)
        Text(stringResource(R.string.ceremony_wearing), color = success, style = MaterialTheme.typography.titleMedium)
    }
}

@Composable
private fun milestoneTitle(
    beat: StoryBeat.Milestone,
    belt: Belt?,
    glasses: BuddyGlasses?,
    buddyName: String,
): String =
    when (beat.kind) {
        MilestoneKind.Belt -> {
            belt?.let { stringResource(R.string.ceremony_belt, stringResource(it.label)) }
                ?: stringResource(R.string.ceremony_new_belt)
        }

        MilestoneKind.BuddyStage -> {
            stringResource(R.string.ceremony_grew_up, buddyName)
        }

        MilestoneKind.Glasses -> {
            stringResource(glassesCopy(glasses).first)
        }
    }

@Composable
private fun milestoneDetail(
    beat: StoryBeat.Milestone,
    belt: Belt?,
    glasses: BuddyGlasses?,
    buddyName: String,
): String =
    when (beat.kind) {
        MilestoneKind.Belt -> {
            belt?.let {
                stringResource(
                    R.string.story_level_brain_power,
                    formatNumber((beat.beltStartBrainPower ?: it.startBrainPower).toDouble(), currentLocale()),
                )
            }
                ?: stringResource(R.string.ceremony_belt_detail)
        }

        MilestoneKind.BuddyStage -> {
            val adult = BuddyStage.entries.firstOrNull { it.name.equals(beat.key, ignoreCase = true) } == BuddyStage.Adult
            stringResource(if (adult) R.string.ceremony_stage_adult else R.string.ceremony_stage_young, buddyName)
        }

        MilestoneKind.Glasses -> {
            stringResource(glassesCopy(glasses).second)
        }
    }

private fun glassesCopy(glasses: BuddyGlasses?): Pair<Int, Int> =
    when (glasses) {
        BuddyGlasses.Star -> R.string.ceremony_glasses_star to R.string.ceremony_glasses_star_detail
        BuddyGlasses.Aviator -> R.string.ceremony_glasses_aviator to R.string.ceremony_glasses_aviator_detail
        BuddyGlasses.CatEye -> R.string.ceremony_glasses_cat_eye to R.string.ceremony_glasses_cat_eye_detail
        BuddyGlasses.Retro -> R.string.ceremony_glasses_retro to R.string.ceremony_glasses_retro_detail
        BuddyGlasses.Monocle -> R.string.ceremony_glasses_monocle to R.string.ceremony_glasses_monocle_detail
        BuddyGlasses.Diamond -> R.string.ceremony_glasses_diamond to R.string.ceremony_glasses_diamond_detail
        BuddyGlasses.Heart -> R.string.ceremony_glasses_heart to R.string.ceremony_glasses_heart_detail
        BuddyGlasses.Shutter -> R.string.ceremony_glasses_shutter to R.string.ceremony_glasses_shutter_detail
        BuddyGlasses.HalfMoon -> R.string.ceremony_glasses_half_moon to R.string.ceremony_glasses_half_moon_detail
        BuddyGlasses.Goggles -> R.string.ceremony_glasses_goggles to R.string.ceremony_glasses_goggles_detail
        BuddyGlasses.Hexagon -> R.string.ceremony_glasses_hexagon to R.string.ceremony_glasses_hexagon_detail
        BuddyGlasses.FlipUp -> R.string.ceremony_glasses_flip_up to R.string.ceremony_glasses_flip_up_detail
        BuddyGlasses.Round, null -> R.string.ceremony_glasses_new to R.string.ceremony_glasses_new_detail
    }

@Composable
internal fun ColumnScope.CertificateScreen(
    beat: StoryBeat.Certificate,
    arrives: Boolean,
) {
    val settle = remember { Animatable(if (arrives) CERTIFICATE_FROM else 1f) }
    LaunchedEffect(Unit) { if (arrives) settle.animateTo(1f, tween(SETTLE_MILLIS, ZoonkMotion.BEAT_MILLIS, ZoonkMotion.EaseSpring)) }
    StageObject {
        DrawnCertificate(
            beat.facts,
            Modifier
                .padding(bottom = if (stageIsShort()) 0.dp else 16.dp)
                .widthIn(max = if (stageIsShort()) 160.dp else 320.dp)
                .fillMaxWidth()
                .scale(settle.value),
        )
    }
    StageTitle(certificateTitle(beat.facts))
}

@Composable
internal fun ColumnScope.ChapterScreen(
    beat: StoryBeat.Chapter,
    arrives: Boolean,
    map: (@Composable () -> Unit)?,
) {
    StageObject { ChapterLine(lessons = null, arrives) }
    StageTitle(stringResource(R.string.mindmaps_chapter_finished))
    StageText(beat.title)
    map?.let {
        Box(Modifier.padding(top = 16.dp).fillMaxWidth()) { it() }
    }
}

@Composable
internal fun ChapterLine(
    lessons: Int?,
    arrives: Boolean,
) {
    val checks = (lessons ?: 0).coerceAtMost(MOST_CHECKS)
    val success = MaterialTheme.colorScheme.tertiary
    val settle = remember { Animatable(if (arrives) SETTLE_FROM else 1f) }
    LaunchedEffect(Unit) { if (arrives) settle.animateTo(1f, tween(SETTLE_MILLIS, ZoonkMotion.BEAT_MILLIS, ZoonkMotion.EaseSpring)) }
    Row(
        Modifier.widthIn(max = 320.dp).fillMaxWidth().clearAndSetSemantics {},
        verticalAlignment = Alignment.CenterVertically,
    ) {
        repeat(checks) {
            Box(Modifier.size(28.dp).background(success, CircleShape), contentAlignment = Alignment.Center) {
                Icon(painterResource(R.drawable.ic_check), null, Modifier.size(14.dp), tint = MaterialTheme.colorScheme.background)
            }
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = 2.dp)
                    .height(2.dp)
                    .background(success),
            )
        }
        if (checks == 0) Box(Modifier.weight(1f).height(2.dp).background(success))
        Icon(painterResource(R.drawable.ic_flag), null, Modifier.size(36.dp).scale(settle.value), tint = success)
        if (checks == 0) Box(Modifier.weight(1f))
    }
}

private const val PERCENT = 100f
private const val ROOMY_MISSIONS = 3
private const val MOST_CHECKS = 6
private const val OUTLINE_ALPHA = 0.4f
private const val HALO_ALPHA = 0.22f
internal const val SETTLE_FROM = 0.6f
private const val CERTIFICATE_FROM = 0.92f
internal const val SETTLE_MILLIS = 650
