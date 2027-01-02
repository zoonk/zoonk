package com.zoonk.schools.data

import com.zoonk.android.data.ApiError
import com.zoonk.android.data.ApiException
import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.android.data.SessionKind
import com.zoonk.android.feature.feedback.FeedbackApi
import com.zoonk.api.models.FeedbackSubmission
import com.zoonk.schools.api.models.AppPlatform
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayInput
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.OpenTownOutput
import com.zoonk.schools.api.models.OpenTownSchoolInput
import com.zoonk.schools.api.models.OpenTownSchoolOutput
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.SeeSchoolDayInput
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.SendBoardPhotoInput
import com.zoonk.schools.api.models.WhoAmIOutput
import com.zoonk.schools.api.models.WriteToZoonkInput
import com.zoonk.schools.files.FileToSend
import java.util.UUID

class LiveSchoolSessionApi(
    private val api: SchoolsClients,
) : SchoolSessionApi {
    override suspend fun whoAmI(session: AuthenticatedSession): WhoAmIOutput = api.ask(session) { tasks.whoAmI(NOTHING_SENT) }.data

    override suspend fun leave(session: AuthenticatedSession) {
        when (session.kind) {
            SessionKind.Account -> {
                api.ask(session) { account.deleteCurrentSession() }
            }

            SessionKind.School -> {
                api.ask(session) { tasks.leaveDevice(NOTHING_SENT) }
            }

            // Nobody signed in with one.
            SessionKind.MessageLink -> {}
        }
    }

    override suspend fun leaveEverywhere(session: AuthenticatedSession) {
        api.ask(session) { tasks.signOutEverywhere(NOTHING_SENT) }
    }
}

/** What somebody writes to our team about the school on their screen, who answer the account's email. */
class LiveHelpApi(
    private val api: SchoolsClients,
    private val schoolId: () -> String?,
) : FeedbackApi {
    override suspend fun send(
        session: AuthenticatedSession?,
        submission: FeedbackSubmission,
    ) {
        val asked =
            WriteToZoonkInput(
                message = submission.message,
                platform = AppPlatform.ANDROID,
                schoolId = schoolId()?.let(UUID::fromString),
                topic = submission.context?.topic?.let { topic -> WriteToZoonkInput.Topic.entries.first { it.value == topic.value } },
            )
        api.ask(session) { tasks.writeToZoonk(asked) }
    }
}

class LiveTodayApi(
    private val api: SchoolsClients,
) : TodayApi {
    /** With tomorrow, so an app left open overnight has the new day before there's a signal. */
    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput =
        api.ask(session) { teaching.listToday(ListTodayInput(bringsTomorrow = true, bringsTopics = true)) }.data

    override suspend fun town(session: AuthenticatedSession): OpenTownOutput = api.ask(session) { tasks.openTown(NOTHING_SENT) }.data

    override suspend fun townSchool(
        session: AuthenticatedSession,
        schoolId: String,
    ): OpenTownSchoolOutput = api.ask(session) { tasks.openTownSchool(OpenTownSchoolInput(UUID.fromString(schoolId))) }.data

    override suspend fun school(
        session: AuthenticatedSession,
        schoolId: String,
    ): SeeSchoolDayOutput? =
        try {
            api.ask(session) { attendance.seeSchoolDay(SeeSchoolDayInput(UUID.fromString(schoolId))) }.data
        } catch (e: ApiException) {
            // Someone with only some of its classes is answered as if it weren't there.
            if (e.error == ApiError.NotFound) null else throw e
        }

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput = api.ask(session) { tasks.openMyDay(NOTHING_SENT) }.data

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> =
        api.ask(session) { people.listChildren(NOTHING_SENT) }.data

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> =
        api.ask(session) { messages.listQuestions(NOTHING_SENT) }.data

    override suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    ) {
        api.ask(session) { teaching.sayHowItWent(input) }
    }

    override suspend fun sendBoardPhoto(
        session: AuthenticatedSession,
        input: SendBoardPhotoInput,
        photo: FileToSend,
    ) {
        api.askSlowly(session) { tasks.sendBoardPhoto(photo.part(), input) }
    }

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> =
        api.ask(session) { messages.listMeetingsTogether(NOTHING_SENT) }.data
}
