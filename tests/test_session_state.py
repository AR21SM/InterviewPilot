"""
Unit tests for session state and final report aggregation.
"""

from agent import EvaluationEvent, InterviewConfig, InterviewSessionState
from agent.main import select_follow_up_prompt
from agent.models import CriterionEvaluation, QuestionStartedEvent
from rag.models import InterviewCard, RubricCriterion


def test_session_state_progression_and_report() -> None:
    """Verify session progression, question index increment, and final report generation."""
    config = InterviewConfig(
        interview_type="behavioral",
        level="mid",
        question_count=2,
        target_role="Software Engineer",
    )

    state = InterviewSessionState(session_id="test_room", config=config)
    assert not state.is_complete()

    card1 = InterviewCard(
        id="b1",
        category="behavioral",
        title="Ownership",
        levels=["mid"],
        question="Tell me about ownership?",
        tags=["ownership"],
        rubric=[RubricCriterion(name="ownership", weight=1.0, description="desc")],
    )

    card2 = InterviewCard(
        id="b2",
        category="behavioral",
        title="Conflict",
        levels=["mid"],
        question="Tell me about conflict?",
        tags=["conflict"],
        rubric=[RubricCriterion(name="conflict", weight=1.0, description="desc")],
    )

    state.advance_question(card1)
    eval1 = EvaluationEvent(
        session_id="test_room",
        question_id="b1",
        question_number=1,
        overall_score=8.0,
        criteria=[],
        strengths=["Clear ownership"],
        improvements=["Add quantifiable impact"],
        evaluation_status="success",
        retrieval_ms=15.0,
        evaluation_ms=450.0,
    )
    state.record_turn_evaluation("Candidate answer 1", eval1, retrieval_ms=15.0, evaluation_ms=450.0)

    assert not state.is_complete()

    state.advance_question(card2)
    eval2 = EvaluationEvent(
        session_id="test_room",
        question_id="b2",
        question_number=2,
        overall_score=6.0,
        criteria=[],
        strengths=["Good communication"],
        improvements=["Listen actively"],
        evaluation_status="success",
        retrieval_ms=20.0,
        evaluation_ms=500.0,
    )
    state.record_turn_evaluation("Candidate answer 2", eval2, retrieval_ms=20.0, evaluation_ms=500.0)

    assert state.is_complete()

    report = state.build_final_report()
    same_report = state.build_final_report()
    assert report.questions_answered == 2
    assert report.session_average == 7.0
    assert len(report.question_breakdown) == 2
    assert "Clear ownership" in report.strengths
    assert state.has_ended
    assert same_report.duration_seconds == report.duration_seconds


def test_question_started_event_contract() -> None:
    """The frontend receives enough structured data to render question progress."""
    event = QuestionStartedEvent(
        session_id="test_room",
        question_id="b1",
        question_number=1,
        question_count=3,
        question_title="Ownership",
        question_text="Tell me about a time you took ownership.",
    )

    assert event.type == "question_started"
    assert event.question_number == 1
    assert event.question_count == 3
    assert event.question_text.startswith("Tell me")


def test_cumulative_follow_up_transcript_and_improved_score() -> None:
    """Follow-up answers combine with the initial answer so re-scoring can improve the question."""
    config = InterviewConfig(interview_type="system_design", level="mid", question_count=1)
    state = InterviewSessionState(session_id="room_followup", config=config)

    card = InterviewCard(
        id="sd_rate",
        category="system_design",
        title="Distributed Rate Limiter",
        levels=["mid"],
        question="Design a distributed rate limiter.",
        tags=["redis"],
        rubric=[
            RubricCriterion(name="high_level_architecture", weight=0.5, description="API gateway + Redis"),
            RubricCriterion(name="scalability_reliability", weight=0.5, description="Redis network partition fail-open vs fail-close"),
        ],
        follow_up_prompts=[
            "How would you prevent hot keys from a viral user?",
            "What happens when the central Redis cluster experiences a network partition?",
        ],
    )

    state.advance_question(card, retrieval_ms=22.5)
    initial_prompt = state.build_cumulative_transcript("Use Redis token bucket in API gateway.")
    assert "Initial Answer:" not in initial_prompt

    eval_main = EvaluationEvent(
        session_id="room_followup",
        question_id="sd_rate",
        question_number=1,
        overall_score=6.0,
        criteria=[
            CriterionEvaluation(criterion="high_level_architecture", score=4, evidence="Redis gateway"),
            CriterionEvaluation(criterion="scalability_reliability", score=2, evidence="Missing partition handling"),
        ],
        strengths=["Good gateway placement"],
        improvements=["Discuss Redis network partition behavior"],
        evaluation_status="success",
        retrieval_ms=22.5,
        evaluation_ms=420.0,
    )
    state.record_turn_evaluation("Use Redis token bucket in API gateway.", eval_main, retrieval_ms=22.5, evaluation_ms=420.0)

    selected = select_follow_up_prompt(card, eval_main)
    assert selected is not None
    assert "network partition" in selected.lower()

    state.follow_up_used_for_current = True
    combined = state.build_cumulative_transcript("Fail open with local fallback counters and alert on-call.")
    assert "Initial Answer:" in combined
    assert "Follow-Up Answer:" in combined

    eval_followup = EvaluationEvent(
        session_id="room_followup",
        question_id="sd_rate",
        question_number=1,
        overall_score=8.0,
        criteria=[
            CriterionEvaluation(criterion="high_level_architecture", score=4, evidence="Redis gateway"),
            CriterionEvaluation(criterion="scalability_reliability", score=4, evidence="Fail open with local fallback"),
        ],
        strengths=["Clear fail-open strategy"],
        improvements=[],
        is_follow_up_turn=True,
        evaluation_status="success",
        retrieval_ms=22.5,
        evaluation_ms=390.0,
    )
    state.record_turn_evaluation("Fail open with local fallback counters and alert on-call.", eval_followup, retrieval_ms=22.5, evaluation_ms=390.0)

    report = state.build_final_report()
    assert report.questions_answered == 1
    assert report.session_average == 8.0
    assert len(report.question_breakdown[0].criteria) == 2
