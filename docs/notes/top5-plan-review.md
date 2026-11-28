# Review — "Top 5 competitive improvements" plan (28 Nov 2026)

Reviewed against the code at commit `01702c3`. The plan file is `top5_competitive_improvements_plan.md` in the
other agent's workspace. Verdict: approve **#1** once its hint design is changed, approve the small useful parts
of **#4** and **#5**, follow `docs/GO-LIVE-ENGAGEMENT.md` §5.1 for **#3**, and leave **#2** until last.

All five are outside `docs/PHASE-1.md`, so per CLAUDE.md they need the user's explicit approval before Phase A.

## Answers to the four open questions

### 1. Where hints are stored — reuse the Tutor session, not an ephemeral call or a new log

- An answer's help level is set only from `help_given` events inside a Tutor session, and only when the attempt
  carries that `session_id`: `_help_level` in `apps/api/app/modules/assessment/service.py`.
- `hint_requested` is not in `EVENT_TYPES` (`apps/api/app/modules/events/models.py`), and nothing reads it. Hints
  sent that way would be invisible to mastery, the Independence Meter, and the mistake-repair rule, which counts
  only unaided answers (`REPAIR_MAX_HELP` in `mistakes/service.py`).
- Do instead: the inline hint opens or reuses a practice session for the question and calls the existing
  `POST /tutor/sessions/{id}/help`. Its help ladder already implements Principle 18 (ask for an attempt first,
  never refuse more than once). The answer is then submitted with that `session_id`.
- The hint text is then stored in the existing conversation tables, so it can be reviewed later with no new table.
- Any new prompt wording goes in a versioned file under `app/llm/prompts/`, uses Flash-Lite or GLM 5.3 Flash
  only, and needs the Tutor evals run (`app.jobs.tutor_eval`).

### 2. Question figures — not stored; crops need a migration

- `question_item` has `has_diagram` and `source_pages`, but no cropped figure. A full-page renderer already
  exists: `render_page_png` in `apps/api/app/modules/knowledge/ocr.py`.
- Cheapest honest version: show the whole source page from the private PDF behind auth (Principle 11). No
  migration needed.
- Cropped figures need a new table and a person approving each crop, the same as lesson diagrams (AC-U14).

### 3. Students adding their own school tests — already allowed

`POST /upcoming-assessments` has no role check, and `resolve_student_id` limits a student to her own record. Only
the "+ Add school test" button is missing.

### 4. IIT placement — inside Subjects, not a sixth item

§5.1 already sets the sidebar to **Today · Subjects · Practice · Tutor · Progress**, with IIT, past papers, mocks,
notebooks and the error log inside those. The plan's own five (with an "Exams" item, and the Tutor moved to a
footer) contradicts it. Follow §5.1. The IIT stream is already shown under Subjects (`/learn/streams`).

## Corrections the plan needs

- **No competitor names in the product.** "ALLEN-Style Exam Studio" and an "ALLEN Pro" theme repeat blocker B3,
  when "SaveMyExams" had to be removed. Name features by what they do. Neither theme exists: the dark theme is
  now just "Dark theme".
- **#4 uses made-up pacing numbers** ("~75s × marks", "> 90s/mark"). Use `curriculum.exam_seconds_per_mark`,
  her papers' own pace: about 72s a mark for Maths and 84s for Sociology. Cambridge IGCSE papers are written, so
  keep the whole paper visible with a question palette and flags rather than one question at a time.
- **#4's recovery drill duplicates work already built.** `POST /assessments/from-mistakes` and the mistakes page's
  "Fix it now" (spaced repair, commit `9a5a5b1`) already do this; link the report to them. While any mark is
  provisional the report stays hidden (AC-E6), which affects every Sociology sitting today.
- **Most of #5 already exists:**
  - The three home-page doors are already built, including the short memory boost (F2, `SessionDoors`).
  - The planner already lifts any test due within 14 days (+3 priority, kind `assessment`, never capped). It's in
    `planner/engine.py`; `planner/daily.py` is the separate daily practice set.

  The real gap is the add-a-test button.
- **#2's ConceptFlow** must go through the same person-approval step as the other 12 diagram types
  (`app.jobs.illustrate --review / --approve`).
- **#1 must not branch on subject names.** Hiding the Polya planning box should key on the config's `answer_input`,
  never on "maths" (CLAUDE.md conventions). That box showing "Algebraic Factorisation" on Sociology questions is a
  real bug.
- **Ctrl+K is low value here.** She uses the app on her phone, and the header already has a "Search a topic, ask
  the Tutor" box.
- **Small inaccuracies to fix:** the test file is `test_assessments.py`; the event field is `type`, not `kind`.

## Suggested order

1. **#1:** a simpler answer box, plus hints that go through the Tutor session.
2. The small parts of **#5** (the add-a-test button) and **#4** (pacing from real exam times; the report linking
   to repair).
3. **#3** as written in §5.1.
4. **#2**: whole source pages first, crops only with approval.

## How to tell it worked

Track answers submitted per week and the share without help (`answers_without_help`). Her record showed 7 answers
in two months. If those numbers don't rise, the friction work hasn't done its job.
