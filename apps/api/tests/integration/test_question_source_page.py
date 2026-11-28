"""The paper page behind a question with a diagram (GET /questions/{id}/source-page/{n}).

Private past-paper PDFs are shown only behind sign-in, only for a page the question itself lists, never for a
question that is not servable, and never for a page a study-reserved question shares (PRINCIPLES 11, 16). The PDF is
a placeholder file and the renderer is stubbed: what is tested is who may see which page.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app.core.config import get_settings
from app.core.db import set_rls_context
from app.main import create_app
from app.modules.assessment.models import QuestionItem
from app.modules.curriculum.models import LearningObjective, Subject, Topic
from app.modules.knowledge.models import KnowledgeDocument, Source

pytestmark = pytest.mark.db
Auth = Callable[..., dict[str, str]]
PNG = b"\x89PNG fixture page"


@pytest.fixture
def world(household_world: SimpleNamespace, tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> SimpleNamespace:
    w = household_world
    (tmp_path / "maths").mkdir()
    (tmp_path / "maths" / "fixture_qp.pdf").write_bytes(b"%PDF-1.4 placeholder")
    monkeypatch.setattr("app.modules.knowledge.ocr.render_page_png", lambda path, index, dpi=150: PNG)
    with w.factory() as s, s.begin():
        set_rls_context(s, user_id=None, role="system")
        objective_id, subject_id = s.execute(
            select(LearningObjective.id, Topic.subject_id)
            .join(Topic, Topic.id == LearningObjective.topic_id)
            .join(Subject, Subject.id == Topic.subject_id)
            .where(Subject.code == "igcse-maths")
            .limit(1)
        ).one()
        source = Source(
            tenant_id=w.tenant_id,
            manifest_key=f"fixture-qp-{uuid4().hex[:8]}",
            title="Fixture question paper",
            owner="test",
            licence="test fixture",
            authority_tier="A",
            acquired_via="test",
            default_content_kind="question",
        )
        s.add(source)
        s.flush()
        s.add(
            KnowledgeDocument(
                tenant_id=w.tenant_id,
                source_id=source.id,
                storage_uri="subjects/maths/fixture_qp.pdf",
                sha256="0" * 64,
                content_type="application/pdf",
            )
        )

        def item(pages: list[int], **overrides: Any) -> Any:
            values: dict[str, Any] = {
                "tenant_id": w.tenant_id,
                "subject_id": subject_id,
                "origin": "past_paper",
                "source_ref": f"test/{uuid4().hex[:10]}",
                "source_id": source.id,
                "source_pages": pages,
                "has_diagram": True,
                "stem": "Fixture stem with a figure.",
                "marks": 2,
                "objective_ids": [objective_id],
                "mark_scheme": {"text": "fixture", "source": "test_fixture"},
                "verification_status": "verified",
            }
            values.update(overrides)
            row = QuestionItem(**values)
            s.add(row)
            s.flush()
            return row.id

        ids = {
            "shown": item([3]),
            "shares_reserved": item([5]),
            "reserved": item([5], reserved_for_study=True),
            "unverified": item([7], verification_status="unverified"),
        }
    settings = get_settings().model_copy(update={"subjects_dir": tmp_path})
    client = TestClient(create_app(settings=settings, session_factory=w.factory))
    return SimpleNamespace(**vars(w), **ids, client=client)


def url(item_id: Any, page: int) -> str:
    return f"/questions/{item_id}/source-page/{page}"


def test_a_question_shows_its_own_page_behind_sign_in(world: SimpleNamespace, auth_headers: Auth) -> None:
    student = auth_headers("test|student")
    page = world.client.get(url(world.shown, 3), headers=student)
    assert page.status_code == 200, page.text
    assert page.headers["content-type"] == "image/png" and page.content == PNG
    assert world.client.get(url(world.shown, 3)).status_code == 401  # never without sign-in
    assert world.client.get(url(world.shown, 4), headers=student).status_code == 404  # not one of its pages


def test_held_out_and_unverified_questions_and_their_pages_stay_hidden(
    world: SimpleNamespace, auth_headers: Auth
) -> None:
    student = auth_headers("test|student")
    assert world.client.get(url(world.reserved, 5), headers=student).status_code == 404
    assert world.client.get(url(world.unverified, 7), headers=student).status_code == 404
    # A practice question on the same page as a held-out study question: the page would show both.
    assert world.client.get(url(world.shares_reserved, 5), headers=student).status_code == 404
