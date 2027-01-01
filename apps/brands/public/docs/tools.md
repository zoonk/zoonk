# Everything a tool can do

The same things from your AI, the [command line](/docs/command-line) (`npx zoonk`) and the [API](/docs/api), after `/v1/companies/{company}`.

## Read

| | Tool | Command | API |
| --- | --- | --- | --- |
| Your company's page, plan and links | `get_company` | `brand show` | `GET` |
| The words on your page, by language | `get_page` | `brand page` | `GET /page` |
| The courses and lessons on your page, in order | `get_page_lessons` | `brand page lessons` | `GET /academy` |
| Your products | `list_products` | `brand products` | `GET /products` |
| What people ask, most asked first | `list_problems` | `brand problems` | `GET /problems` |
| One thing people ask, and what answers it | `get_problem` | `brand problem` | `GET /problems/{problemId}` |
| Every course and lesson you have, your team's too | `list_courses` | `brand courses` | `GET /courses` |
| One course's chapters and lessons | `get_course` | `brand course` | `GET /courses/{courseId}` |
| One lesson's screens | `get_lesson` | `brand lesson` | `GET /lessons/{lessonId}` |
| One lesson's practice questions | `list_lesson_questions` | `brand lesson questions` | `GET /lessons/{lessonId}/questions` |
| One chapter's map | `get_chapter_map` | `brand chapter map` | `GET /chapters/{chapterId}/map` |
| Your websites, and what your lessons are written from | `list_sources` | `brand sources` | `GET /sources` |
| Your job openings | `list_openings` | `brand openings` | `GET /openings` |
| People who agreed you see them | `list_people` | `brand people` | `GET /people` |
| One person, and how far they are | `get_person` | `brand person` | `GET /people/{personId}` |
| How far people get in each lesson, and how many learn | `get_numbers` | `brand numbers` | `GET /numbers` |
| This month's bill so far | `get_bill` | `brand bill` | `GET /bill` |
| What can change, and how | `describe_changes` | `brand changes options` | `GET /change-options` |
| What changes would do, storing nothing | `check_changes` | `brand changes check` | `POST /change-checks` |
| Changes waiting, or everything that happened | `list_changes` | `brand changes` | `GET /changes` |
| Whether suggested changes were approved | `get_changes` | `brand changes status` | `GET /changes/{batchId}` |

## Suggest

Nothing here changes your page or your bill. A person [approves it first](/docs/approving), with a passkey.

| | Tool | Command | API |
| --- | --- | --- | --- |
| Suggest changes for an admin to approve | `propose_changes` | `brand changes propose` | `POST /changes` |
| Suggest putting back what changes replaced | `undo_changes` | `brand changes undo` | `POST /changes/{batchId}/undo` |
| Take back suggestions nobody approved yet | `withdraw_changes` | `brand changes withdraw` | `POST /changes/{batchId}/withdraw` |
| Keep a picture at an address, for a lesson | `attach_picture` | `brand attach` | `POST /pictures/from-address` |
| A page where someone adds the pictures a lesson needs | `ask_for_pictures` | `brand pictures ask` | `POST /pictures/asks` |
| Keep a typeface for your page | `attach_font` | `brand fonts attach` | `POST /fonts` |
| Prepare a monthly limit for your bill, for an owner to approve | `prepare_monthly_limit` | `brand limit` | `POST /monthly-limit` |
| Prepare paying for people who prepare for your jobs, for an owner to approve | `prepare_pay_for_applicants` | `brand openings pay` | `POST /openings/pay` |
| Prepare your page in one more language, for an admin to approve | `prepare_page_language` | `brand page language` | `POST /page/languages` |
| Prepare another address for your page, for an owner to approve | `prepare_page_address` | `brand page address` | `POST /page/address` |

What can change: your page's words, topics and products, lessons with their pictures and code, courses for your page and for your team, documents, job openings, and your company's name, color, languages and social links. `describe_changes` says how.
