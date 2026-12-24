# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (`npx zoonk`) and the [API](/docs/api), after `/v1/companies/{company}`.

## Read

| | Tool | Command | API |
| --- | --- | --- | --- |
| Your company's page, plan and links | `get_company` | `brand show` | `GET` |
| The words on your page, by language | `get_page` | `brand page` | `GET /page` |
| Your products | `list_products` | `brand products` | `GET /products` |
| What customers struggle with, most common first | `list_problems` | `brand problems` | `GET /problems` |
| One problem, and what people wrote about it | `get_problem` | `brand problem` | `GET /problems/{problemId}` |
| Your courses, and how many people started each | `list_courses` | `brand courses` | `GET /courses` |
| One course's chapters and lessons | `get_course` | `brand course` | `GET /courses/{courseId}` |
| One lesson's screens | `get_lesson` | `brand lesson` | `GET /lessons/{lessonId}` |
| One lesson's practice questions | `list_lesson_questions` | `brand lesson questions` | `GET /lessons/{lessonId}/questions` |
| One chapter's map | `get_chapter_map` | `brand chapter map` | `GET /chapters/{chapterId}/map` |
| What your lessons are written from | `list_documents` | `brand documents` | `GET /documents` |
| Your job openings | `list_openings` | `brand openings` | `GET /openings` |
| People who agreed you see them | `list_people` | `brand people` | `GET /people` |
| One person, and how far they are | `get_person` | `brand person` | `GET /people/{personId}` |
| How many people learn, week by week | `get_numbers` | `brand numbers` | `GET /numbers` |
| This month's bill so far | `get_bill` | `brand bill` | `GET /bill` |
| What can change, and how | `describe_changes` | `brand changes options` | `GET /change-options` |
| What changes would do, storing nothing | `check_changes` | `brand changes check` | `POST /change-checks` |
| Changes waiting, or everything that happened | `list_changes` | `brand changes` | `GET /changes` |
| Whether suggested changes were approved | `get_changes` | `brand changes status` | `GET /changes/{batchId}` |
| Your company, its teams and how many people | `get_workplace` | `brand workplace` | `GET /workplace` |
| The courses your team can take | `list_trainings` | `brand trainings` | `GET /trainings` |
| One course, and how it goes | `get_training` | `brand training` | `GET /trainings/{trainingId}` |
| What a course's documents say, and what it leaves out | `list_points` | `brand training points` | `GET /trainings/{trainingId}/points` |
| The documents your courses come from | `list_work_documents` | `brand work-documents` | `GET /work-documents` |
| The conversations your team practices | `list_situations` | `brand situations` | `GET /situations` |
| What's required, and how much is done | `list_required` | `brand required` | `GET /required` |
| What each team knows and what's hard | `get_results` | `brand results` | `GET /results` |
| What you pay for your team | `get_team_bill` | `brand team-bill` | `GET /team-bill` |
| Whether something you asked was approved | `get_request` | `brand request` | `GET /requests/{requestId}` |

## Suggest

Nothing here changes your page or your bill. A person [approves it first](/docs/approving), with a passkey.

| | Tool | Command | API |
| --- | --- | --- | --- |
| Suggest changes for an admin to approve | `propose_changes` | `brand changes propose` | `POST /changes` |
| Suggest putting back what changes replaced | `undo_changes` | `brand changes undo` | `POST /changes/{batchId}/undo` |
| Take back suggestions nobody approved yet | `withdraw_changes` | `brand changes withdraw` | `POST /changes/{batchId}/withdraw` |
| Prepare a monthly limit for your bill, for an owner to approve | `prepare_monthly_limit` | `brand limit` | `POST /monthly-limit` |
| Prepare paying for people who prepare for your jobs, for an owner to approve | `prepare_pay_for_applicants` | `brand openings pay` | `POST /openings/pay` |
| Prepare your page in one more language, for an admin to approve | `prepare_page_language` | `brand page language` | `POST /page/languages` |
| Ask to give something to your teams, for a person to approve | `ask_for_team` | `brand ask` | `POST /requests` |
| Take back a request nobody decided yet | `withdraw_request` | `brand request withdraw` | `POST /requests/{requestId}/withdraw` |

What can change: your page's words, products, courses, chapters, lessons and their screens, practice questions, documents, job openings, and your company's name, color and languages. `describe_changes` says how.
