package com.zoonk.schools.data

import com.zoonk.android.data.AuthenticatedSession
import com.zoonk.schools.api.models.ListChildrenOutputInner
import com.zoonk.schools.api.models.ListMeetingsTogetherOutputInner
import com.zoonk.schools.api.models.ListQuestionsOutputInner
import com.zoonk.schools.api.models.ListTodayOutput
import com.zoonk.schools.api.models.OpenMyDayOutput
import com.zoonk.schools.api.models.OpenTownOutput
import com.zoonk.schools.api.models.OpenTownSchoolOutput
import com.zoonk.schools.api.models.SayHowItWentInput
import com.zoonk.schools.api.models.SeeSchoolDayOutput
import com.zoonk.schools.api.models.SendBoardPhotoInput
import com.zoonk.schools.files.FileToSend

/** For a test that asks the school for nobody's day. */
object NoDay : TodayApi {
    override suspend fun teacher(session: AuthenticatedSession): ListTodayOutput = error("Not asked")

    override suspend fun town(session: AuthenticatedSession): OpenTownOutput = error("Not asked")

    override suspend fun townSchool(
        session: AuthenticatedSession,
        schoolId: String,
    ): OpenTownSchoolOutput = error("Not asked")

    override suspend fun school(
        session: AuthenticatedSession,
        schoolId: String,
    ): SeeSchoolDayOutput? = error("Not asked")

    override suspend fun student(session: AuthenticatedSession): OpenMyDayOutput = error("Not asked")

    override suspend fun children(session: AuthenticatedSession): List<ListChildrenOutputInner> = error("Not asked")

    override suspend fun questions(session: AuthenticatedSession): List<ListQuestionsOutputInner> = error("Not asked")

    override suspend fun sayHowItWent(
        session: AuthenticatedSession,
        input: SayHowItWentInput,
    ) = error("Not asked")

    override suspend fun sendBoardPhoto(
        session: AuthenticatedSession,
        input: SendBoardPhotoInput,
        photo: FileToSend,
    ) = error("Not asked")

    override suspend fun meetingsTogether(session: AuthenticatedSession): List<ListMeetingsTogetherOutputInner> = error("Not asked")
}
