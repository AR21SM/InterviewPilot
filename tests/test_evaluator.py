"""
Unit tests for structured evaluation and weighted score calculations.
"""

import json
from unittest.mock import AsyncMock, MagicMock

import pytest
from openai import AsyncOpenAI

from agent.evaluator import ResponseEvaluator
from agent.models import AnswerEvaluation, CriterionEvaluation
from rag.models import InterviewCard, RubricCriterion


def test_deterministic_weighted_score_calculation() -> None:
    """Verify that rubric scores (1-5 scale) map deterministically to 1-10 overall score using weights."""
    card = InterviewCard(
        id="test_card",
        category="behavioral",
        title="Test Card",
        levels=["mid"],
        question="Test Question?",
        tags=["test"],
        rubric=[
            RubricCriterion(name="ownership", weight=0.6, description="Ownership"),
            RubricCriterion(name="impact", weight=0.4, description="Impact"),
        ],
    )

    evals_perfect = [
        CriterionEvaluation(criterion="ownership", score=5, evidence="Perfect ownership snippet"),
        CriterionEvaluation(criterion="impact", score=5, evidence="Perfect impact snippet"),
    ]
    score_perfect = ResponseEvaluator.calculate_weighted_score(card, evals_perfect)
    assert score_perfect == 10.0

    evals_mixed = [
        CriterionEvaluation(criterion="ownership", score=3, evidence="Some ownership"),
        CriterionEvaluation(criterion="impact", score=5, evidence="Great impact"),
    ]
    score_mixed = ResponseEvaluator.calculate_weighted_score(card, evals_mixed)
    assert score_mixed == 7.6

    evals_min = [
        CriterionEvaluation(criterion="ownership", score=1, evidence="No ownership"),
        CriterionEvaluation(criterion="impact", score=1, evidence="No impact"),
    ]
    score_min = ResponseEvaluator.calculate_weighted_score(card, evals_min)
    assert score_min == 2.0


def test_missing_criterion_penalized_in_weighted_score() -> None:
    """Verify that if LLM omits a criterion, it receives minimum score 1/5 and the full rubric denominator is enforced."""
    card = InterviewCard(
        id="test_card",
        category="behavioral",
        title="Test Card",
        levels=["mid"],
        question="Test Question?",
        tags=["test"],
        rubric=[
            RubricCriterion(name="ownership", weight=0.5, description="Ownership"),
            RubricCriterion(name="impact", weight=0.5, description="Impact"),
        ],
    )

    evals_partial = [
        CriterionEvaluation(criterion="ownership", score=5, evidence="Great ownership"),
    ]
    score = ResponseEvaluator.calculate_weighted_score(card, evals_partial)
    assert score == 6.0


@pytest.mark.asyncio
async def test_empty_transcript_failure_status() -> None:
    """Verify that empty candidate responses return evaluation_status = 'failed' without fake scores."""
    card = InterviewCard(
        id="test_card",
        category="behavioral",
        title="Test Card",
        levels=["mid"],
        question="Test Question?",
        tags=["test"],
        rubric=[RubricCriterion(name="c1", weight=1.0, description="d1")],
    )

    mock_client = MagicMock(spec=AsyncOpenAI)
    evaluator = ResponseEvaluator(client=mock_client)
    res = await evaluator.evaluate_response(
        session_id="s1",
        question_number=1,
        card=card,
        candidate_transcript="   ",
    )

    assert res.evaluation_status == "failed"
    assert res.overall_score == 0.0


@pytest.mark.asyncio
async def test_evaluator_falls_back_to_json_object_when_parse_fails() -> None:
    """When structured parse raises, ResponseEvaluator retries cleanly using json_object mode."""
    card = InterviewCard(
        id="test_card",
        category="technical",
        title="LRU Cache",
        levels=["mid"],
        question="Design an LRU cache.",
        tags=["cache"],
        rubric=[
            RubricCriterion(name="data_structure_choice", weight=0.5, description="HashMap + DLL"),
            RubricCriterion(name="time_space_complexity", weight=0.5, description="O(1) get/put"),
        ],
    )

    fallback_payload = AnswerEvaluation(
        criterion_scores=[
            CriterionEvaluation(criterion="data_structure_choice", score=4, evidence="HashMap + DLL"),
            CriterionEvaluation(criterion="time_space_complexity", score=5, evidence="O(1) get and put"),
        ],
        strengths=["Exact O(1) complexity analysis"],
        improvements=["Mention capacity=1 edge case"],
        spoken_feedback="Strong data structure choice and complexity analysis.",
        targeted_follow_up=None,
    )

    mock_client = MagicMock()
    mock_client.beta.chat.completions.parse = AsyncMock(side_effect=RuntimeError("schema mismatch"))
    fallback_msg = MagicMock()
    fallback_msg.content = json.dumps(fallback_payload.model_dump())
    fallback_resp = MagicMock()
    fallback_resp.choices = [MagicMock(message=fallback_msg)]
    mock_client.chat.completions.create = AsyncMock(return_value=fallback_resp)

    evaluator = ResponseEvaluator(client=mock_client)
    res = await evaluator.evaluate_response(
        session_id="s_fallback",
        question_number=1,
        card=card,
        candidate_transcript="Use a hash map pointing to doubly linked list nodes for O(1) get and put.",
    )

    assert res.evaluation_status == "success"
    assert res.overall_score == 9.0
    assert res.spoken_feedback == "Strong data structure choice and complexity analysis."
    mock_client.chat.completions.create.assert_awaited_once()
