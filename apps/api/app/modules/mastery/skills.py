"""Skill profile rule v2 (pure): how well the student performs on each assessment objective.

Evidence is a final (or reviewed) evaluation whose marks are split by skill. An answer is evidence only for the
skills its question tests: a 2-mark "State two" part tests AO1 alone, so it says nothing about AO2 (v1 scored every
skill on every answer, and each full-mark short answer counted as AO2 = 0). For one answer, a tested skill's share
of the available marks is its syllabus weighting (subject config ``skill_weights``) renormalised over the skills
that question tests; the skill scores ``awarded_for_skill / (marks_available × share)``, capped at 1. The profile
score is the mean over evidence. An answer whose tested skills are unknown falls back to every weighted skill.
Pipelines that do not split marks by skill (structured_math today) produce no skill evidence.
"""

from __future__ import annotations

from collections import defaultdict
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

RULE_VERSION = "skills_v2"


@dataclass(frozen=True)
class SkillEvidence:
    marks_available: float
    skill_marks: Mapping[str, float]
    tested: frozenset[str] | None = None  # skill codes the question tests; None when unknown


@dataclass(frozen=True)
class SkillScore:
    score: float
    evidence_count: int


def skill_scores(evidence: Sequence[SkillEvidence], weights: Mapping[str, float]) -> dict[str, SkillScore]:
    totals: dict[str, list[float]] = defaultdict(list)
    for item in evidence:
        if item.marks_available <= 0:
            continue
        scored = {c: w for c, w in weights.items() if w > 0 and (item.tested is None or c in item.tested)}
        if not scored:
            continue
        whole = sum(scored.values())
        for code, weight in scored.items():
            awarded = item.skill_marks.get(code, 0.0)
            totals[code].append(min(1.0, max(0.0, awarded) / (item.marks_available * weight / whole)))
    return {code: SkillScore(round(sum(v) / len(v), 3), len(v)) for code, v in totals.items() if v}
