"""Skill profile rule v2 (pure)."""

from __future__ import annotations

import pytest

from app.modules.mastery.skills import SkillEvidence, skill_scores

WEIGHTS = {"AO1": 0.4, "AO2": 0.4, "AO3": 0.2}


def test_scores_use_syllabus_weights_and_cap_at_one() -> None:
    evidence = [
        SkillEvidence(10, {"AO1": 4, "AO2": 2, "AO3": 2}),  # AO1 4/4 = 1.0, AO2 2/4 = 0.5, AO3 2/2 = 1.0
        SkillEvidence(10, {"AO1": 6, "AO2": 1}),  # AO1 capped at 1.0, AO2 0.25, AO3 0.0
    ]
    scores = skill_scores(evidence, WEIGHTS)
    assert scores["AO1"].score == pytest.approx(1.0)
    assert scores["AO2"].score == pytest.approx(0.375)
    assert scores["AO3"].score == pytest.approx(0.5)
    assert all(s.evidence_count == 2 for s in scores.values())


def test_no_evidence_or_weights_gives_no_scores() -> None:
    assert skill_scores([], WEIGHTS) == {}
    assert skill_scores([SkillEvidence(4, {"AO1": 4})], {}) == {}


def test_an_answer_scores_only_the_skills_its_question_tests() -> None:
    """v2: a full-mark 2-mark "State two" answer (AO1 only) is perfect AO1 evidence and no AO2 evidence."""
    evidence = [SkillEvidence(2, {"AO1": 2, "AO2": 0, "AO3": 0}, frozenset({"AO1"}))]
    scores = skill_scores(evidence, WEIGHTS)
    assert scores["AO1"].score == pytest.approx(1.0)
    assert "AO2" not in scores and "AO3" not in scores


def test_weights_are_shared_out_over_the_tested_skills() -> None:
    # AO1+AO2 equally weighted, so each expects half of 4 marks: AO1 2/2 = 1.0, AO2 1/2 = 0.5.
    evidence = [SkillEvidence(4, {"AO1": 2, "AO2": 1}, frozenset({"AO1", "AO2"}))]
    scores = skill_scores(evidence, WEIGHTS)
    assert scores["AO1"].score == pytest.approx(1.0)
    assert scores["AO2"].score == pytest.approx(0.5)
    assert "AO3" not in scores


def test_short_answers_no_longer_drag_a_skill_down() -> None:
    essay = SkillEvidence(10, {"AO1": 4, "AO2": 3, "AO3": 2}, frozenset({"AO1", "AO2", "AO3"}))
    short = SkillEvidence(2, {"AO1": 2, "AO2": 0, "AO3": 0}, frozenset({"AO1"}))
    alone = skill_scores([essay], WEIGHTS)["AO2"]
    with_shorts = skill_scores([essay, short, short], WEIGHTS)["AO2"]
    assert with_shorts == alone


def test_unknown_tags_fall_back_to_every_weighted_skill() -> None:
    scores = skill_scores([SkillEvidence(10, {"AO1": 4, "AO2": 2, "AO3": 2})], WEIGHTS)
    assert set(scores) == {"AO1", "AO2", "AO3"}
