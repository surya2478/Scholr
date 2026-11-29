"""Screen the Sociology marker's advice on short parts: v1 against the current prompt. Nothing is saved.

Built for essay_mark v2 (29 Nov 2026), after a full-mark answer to a 2-mark "State two" part was told to "develop
your points further". Scripts are deterministic, made from verified bank items' own mark-scheme answer lists:
- knowledge-only parts (tagged AO1 alone, points-marked): two listed points (gold: full marks) and one listed point
  (gold: 1). Advice to explain, develop or add an example is wrong here: the scheme credits one mark per point.
- control parts (tagged AO1+AO2, 4 marks): two listed points with no development (gold: 2). Advice to develop is
  right here, and must survive the change.
Each script is marked by the first marker role once per prompt version, single-marked: v1 straight from the model,
the current version through the pipeline with its knowledge-only guard. "Advises development" is a keyword screen
over next_step and missing, for this report only; nothing in the app reads free text this way.

Usage (from apps/api):
  uv run python -m app.jobs.essay_mark_eval [--per-kind 12]          # estimate only
  uv run python -m app.jobs.essay_mark_eval [--per-kind 12] --run    # calls
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, replace
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from sqlalchemy import select

import app.models_registry  # noqa: F401
from app.core.config import API_ROOT
from app.core.db import session_scope
from app.llm.factory import build_gateway
from app.llm.gateway import CallContext, LLMError
from app.modules.assessment.models import QuestionItem
from app.modules.curriculum import service as curriculum
from app.modules.curriculum.models import Subject
from app.modules.evaluation import essay_levels
from app.modules.evaluation.essay_levels import EssayInput, EssayMarking
from app.modules.subjects.service import taught_config_for

SUBJECT = "igcse-sociology"
REPORTS_DIR = API_ROOT.parents[1] / "evals" / "reports"
COST_PER_CALL_USD = 0.0004  # Flash-Lite marker, with a retry margin
CURRENT = "v2"  # the version the pipeline loads (latest file in app/llm/prompts/essay_mark)
BULLET = re.compile(r"^\s*[�•]\s*")
# "Give a second example" is right for a "Give two examples" part, so a bare "example" does not count.
DEVELOP = re.compile(
    r"\b(develop|elaborat|expand|explain|link|further detail|more detail|(an|with|add|adding|using|use) examples?\b)",
    re.I,
)
# Pass: the wrong advice is gone on knowledge-only parts, the right advice stays on control parts, marks hold.
PASS = {"knowledge_only_advice_max": 0.0, "control_advice_min": 0.6, "within_one_of_gold_min": 0.9}


@dataclass(frozen=True)
class Case:
    tenant_id: UUID
    source_ref: str
    kind: str  # full | one_point | control
    gold: int
    inp: EssayInput


def listed_points(scheme: str) -> list[str]:
    """The scheme's own "Possible answers" bullets, each cut to its first clause."""
    points: list[str] = []
    current: list[str] | None = None
    for line in scheme.splitlines():
        if BULLET.match(line):
            if current:
                points.append(" ".join(current))
            current = [BULLET.sub("", line).strip()]
        elif current is not None and line.strip():
            current.append(line.strip())
    if current:
        points.append(" ".join(current))
    out = []
    for p in points:
        head = re.split(r"[;–—]| - |�", p)[0].strip(" .;")
        if head and "any other" not in head.lower():
            out.append(head)
    return out


def build_cases(per_kind: int) -> list[Case]:
    config = taught_config_for(SUBJECT)
    ev = config.evaluation
    with session_scope(user_id=None, role="system") as s:
        subject_id = s.scalar(select(Subject.id).where(Subject.code == SUBJECT))
        codes = {sid: code for code, (sid, _n) in curriculum.skills_by_code(s, subject_id).items()}
        rows = s.scalars(
            select(QuestionItem)
            .where(QuestionItem.subject_id == subject_id, QuestionItem.reserved_for_study.is_(False))
            .order_by(QuestionItem.source_ref)
        ).all()
        buckets: dict[str, list[Case]] = defaultdict(list)
        for row in rows:
            tested = tuple(sorted(codes[x] for x in (row.skill_ids or []) if x in codes))
            points = listed_points(str((row.mark_scheme or {}).get("text", "")))
            if len(points) < 2:
                continue
            base = EssayInput(
                marks=row.marks,
                stem=row.stem,
                context=row.context,
                command_word=row.command_word,
                mark_scheme=str((row.mark_scheme or {}).get("text", "")),
                answer="",
                evaluator_role=ev.evaluator_role,
                second_evaluator_role=None,
                dual_marking=False,
                max_disagreement=dict(ev.max_disagreement),
                confidence_threshold=ev.confidence_threshold,
                calibrated=True,
                level_guide=dict(ev.level_guide),
                mistake_categories=tuple(config.mistake_categories),
                mistake_labels=tuple(config.common_mistakes),
                tested_skills=tested,
            )
            if row.marks == 2 and essay_levels.knowledge_only(base):
                buckets["full"].append(
                    Case(row.tenant_id, row.source_ref, "full", 2, replace(base, answer="\n".join(points[:2])))
                )
                buckets["one_point"].append(
                    Case(row.tenant_id, row.source_ref, "one_point", 1, replace(base, answer=points[0]))
                )
            elif row.marks == 4 and tested == ("AO1", "AO2"):
                buckets["control"].append(
                    Case(row.tenant_id, row.source_ref, "control", 2, replace(base, answer="\n".join(points[:2])))
                )
        s.rollback()
    return [c for kind in ("full", "one_point", "control") for c in buckets[kind][:per_kind]]


def _advises_development(m: dict[str, Any]) -> bool:
    return bool(DEVELOP.search(m["next_step"] or "")) or any(DEVELOP.search(x) for x in m["missing"])


def mark(gateway: Any, case: Case, version: str) -> dict[str, Any]:
    ctx = CallContext(request_id=f"essay_mark_eval:{version}", tenant_id=case.tenant_id)
    try:
        if version == "v1":
            checks = essay_levels.check_answer(
                case.inp.answer, marks=case.inp.marks, command_word=case.inp.command_word, stem=case.inp.stem
            )
            raw: EssayMarking = gateway.structured(
                case.inp.evaluator_role,
                essay_levels.PROMPT,
                essay_levels._variables(case.inp, checks),
                EssayMarking,
                ctx,
                prompt_version="v1",
            ).value
            out = {"marks": raw.marks_awarded, "next_step": raw.next_step, "missing": raw.missing, "ao": raw.ao_marks}
        else:
            o = essay_levels.evaluate(gateway, ctx, case.inp)
            out = {
                "marks": o.marks_awarded,
                "next_step": o.feedback["next_step"],
                "missing": o.markers[0]["missing"] if o.markers else [],
                "ao": o.markers[0]["ao_marks"] if o.markers else None,
            }
    except LLMError as exc:
        return {"error": exc.code}
    out["ao"] = out["ao"].model_dump() if hasattr(out["ao"], "model_dump") else out["ao"]
    out["advises_development"] = _advises_development(out)
    return out


def summarise(results: list[dict[str, Any]], version: str) -> dict[str, Any]:
    rows = [r for r in results if "error" not in r[version]]

    def share(kind: str, test: Any) -> float | None:
        xs = [r for r in rows if r["kind"] == kind]
        return round(sum(1 for r in xs if test(r)) / len(xs), 3) if xs else None

    ko = [r for r in rows if r["kind"] in ("full", "one_point")]
    return {
        "errors": sum(1 for r in results if "error" in r[version]),
        "knowledge_only_advice": round(sum(r[version]["advises_development"] for r in ko) / len(ko), 3) if ko else None,
        "full_mark_advice": share("full", lambda r: r[version]["advises_development"]),
        "control_advice": share("control", lambda r: r[version]["advises_development"]),
        "knowledge_only_ao2_or_ao3": sum(
            1 for r in ko if r[version]["ao"] and (r[version]["ao"].get("AO2", 0) or r[version]["ao"].get("AO3", 0))
        ),
        "within_one_of_gold": round(sum(abs(r[version]["marks"] - r["gold"]) <= 1 for r in rows) / len(rows), 3)
        if rows
        else None,
        "exact_gold": round(sum(r[version]["marks"] == r["gold"] for r in rows) / len(rows), 3) if rows else None,
    }


def main(argv: list[str]) -> None:
    parser = argparse.ArgumentParser(prog="app.jobs.essay_mark_eval")
    parser.add_argument("--per-kind", type=int, default=12)
    parser.add_argument("--concurrency", type=int, default=4)
    parser.add_argument("--run", action="store_true", help="make the calls (otherwise print the estimate)")
    args = parser.parse_args(argv)

    cases = build_cases(args.per_kind)
    counts = {k: sum(c.kind == k for c in cases) for k in ("full", "one_point", "control")}
    calls = len(cases) * 2
    print(f"{len(cases)} scripts {counts}; {calls} calls (v1 + current); about ${calls * COST_PER_CALL_USD:.3f}")
    if not args.run:
        print("(estimate only; add --run to make the calls)")
        return

    gateway = build_gateway()
    current = CURRENT

    def one(case: Case) -> dict[str, Any]:
        return {
            "source_ref": case.source_ref,
            "kind": case.kind,
            "gold": case.gold,
            "tested": list(case.inp.tested_skills),
            "v1": mark(gateway, case, "v1"),
            current: mark(gateway, case, current),
        }

    with ThreadPoolExecutor(max_workers=args.concurrency) as pool:
        results = list(pool.map(one, cases))
    summary = {v: summarise(results, v) for v in ("v1", current)}
    now = summary[current]
    passed = (
        now["knowledge_only_advice"] is not None
        and now["knowledge_only_advice"] <= PASS["knowledge_only_advice_max"]
        and (now["control_advice"] is None or now["control_advice"] >= PASS["control_advice_min"])
        and (now["within_one_of_gold"] or 0) >= PASS["within_one_of_gold_min"]
    )
    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%d-%H%M")
    path = REPORTS_DIR / f"essay_mark_{SUBJECT}_v1-vs-{current}_{stamp}.json"
    path.write_text(
        json.dumps(
            {"subject": SUBJECT, "pass_rule": PASS, "passed": passed, "summary": summary, "cases": results},
            indent=2,
            default=str,
        ),
        encoding="utf-8",
    )
    print(json.dumps(summary, indent=2))
    print(f"{'PASS' if passed else 'FAIL'} — report: {path}")


if __name__ == "__main__":
    main(sys.argv[1:])
