import json
import re
from typing import Any

from app.core.config import settings
from app.core.logging import logger


def _extract_json_block(text: str) -> Any:
    trimmed = text.strip()
    fenced = re.search(r"```(?:json)?\s*([\s\S]*?)```", trimmed)
    if fenced:
        trimmed = fenced.group(1).strip()
    return json.loads(trimmed)


def _call_gemini_text(prompt: str, response_mime_type: str | None = None) -> str | None:
    """Invoke Google GenAI SDK cleanly with fail-safe error isolation."""
    if not settings.GEMINI_API_KEY:
        return None
    try:
        from google import genai
        from google.genai import types

        client = genai.Client(api_key=settings.GEMINI_API_KEY)
        config_kwargs: dict[str, Any] = {"temperature": 0.35}
        if response_mime_type:
            config_kwargs["response_mime_type"] = response_mime_type
        response = client.models.generate_content(
            model=settings.GEMINI_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(**config_kwargs),
        )
        return (response.text or "").strip() or None
    except Exception as exc:
        logger.warning("Gemini API call degraded to grounded fallback: %s", type(exc).__name__)
        return None


def generate_five_pdf_questions(
    pdf_title: str, subject: str, extracted_text: str, key_topics: list[str]
) -> tuple[list[dict[str, Any]], bool]:
    """Generate 5 structured viva questions from uploaded PDF content."""
    topics = key_topics[:5] if key_topics else [f"{subject} Core Concepts", "System Architecture", "Edge Cases"]
    prompt = f"""
You are a senior Computer Science faculty examiner designing a 5-question oral viva.
Course PDF: {pdf_title} ({subject})
Key Topics: {", ".join(topics)}
Source Excerpt:
{extracted_text[:6000]}

Return STRICT JSON array of exactly 5 objects with keys:
- questionNumber (1..5)
- questionText (specific oral viva question grounded in the excerpt, max 220 chars)
- topic (short topic label)
- difficulty ("Easy" | "Medium" | "Hard")
- contextSnippet (short quote/reference from the PDF excerpt)
"""
    raw = _call_gemini_text(prompt, response_mime_type="application/json")
    if raw:
        try:
            parsed = _extract_json_block(raw)
            if isinstance(parsed, list) and len(parsed) >= 5:
                normalized = []
                for idx, item in enumerate(parsed[:5]):
                    diff = item.get("difficulty", "Medium")
                    if diff not in {"Easy", "Medium", "Hard"}:
                        diff = "Medium"
                    normalized.append(
                        {
                            "questionNumber": idx + 1,
                            "questionText": str(item.get("questionText", "")).strip()[:1000],
                            "topic": str(item.get("topic") or topics[idx % len(topics)])[:120],
                            "difficulty": diff,
                            "contextSnippet": str(item.get("contextSnippet") or "")[:400] or None,
                        }
                    )
                if all(q["questionText"] for q in normalized):
                    return normalized, True
        except Exception:
            pass

    # Deterministic syllabus-grounded fallback
    snippets = [line.strip() for line in extracted_text.splitlines() if len(line.strip()) > 30][:5]
    difficulties = ["Easy", "Medium", "Medium", "Hard", "Hard"]
    questions = []
    for i in range(5):
        topic = topics[i % len(topics)]
        snippet = snippets[i % len(snippets)][:240] if snippets else f"Grounded in {pdf_title}"
        questions.append(
            {
                "questionNumber": i + 1,
                "questionText": (
                    f"Based on {pdf_title}, explain the core mechanism behind {topic} "
                    "and describe one practical failure mode or trade-off."
                ),
                "topic": topic,
                "difficulty": difficulties[i],
                "contextSnippet": snippet,
            }
        )
    return questions, False


def generate_follow_up_question(
    question_text: str, topic: str, student_answer: str, pdf_context: str
) -> str:
    prompt = f"""
You are conducting an oral viva on {topic}.
Question asked: {question_text}
Student answer: {student_answer}
Reference context: {pdf_context[:1500]}

Ask ONE concise probing follow-up question (max 25 words) testing depth or edge cases.
Return only the follow-up question text.
"""
    raw = _call_gemini_text(prompt)
    if raw:
        return raw.replace("\n", " ").strip()[:300]

    word_count = len(student_answer.split())
    if word_count < 15:
        return f"Could you expand on the concrete failure scenario and complexity trade-off in {topic}?"
    return f"Under concurrent load or partial failure in {topic}, which invariant breaks first and how do you mitigate it?"


def evaluate_interview_session(
    pdf_title: str,
    track: str,
    questions: list[dict[str, Any]],
    speech_metrics: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], list[dict[str, Any]], int, int, int, bool]:
    """Evaluate all answered viva questions via Gemini or rubric fallback."""
    condensed_qa = [
        {
            "questionNumber": q.get("questionNumber"),
            "topic": q.get("topic"),
            "questionText": q.get("questionText"),
            "studentAnswer": q.get("studentAnswer") or "",
            "followUpQuestion": q.get("followUpQuestion") or "",
            "studentFollowUpAnswer": q.get("studentFollowUpAnswer") or "",
        }
        for q in questions
    ]

    prompt = f"""
Evaluate this academic oral viva for '{pdf_title}' (track: {track}).
Responses JSON:
{json.dumps(condensed_qa)}

Return STRICT JSON object with:
- overallScore (0..100 int)
- technicalScore (0..100 int)
- deliveryScore (0..100 int)
- readinessLevel ("Placement Ready" | "On Track" | "Needs Practice")
- executiveSummary (2 factual sentences)
- strengths (list of 2-3 strings)
- gaps (list of 2-3 strings)
- nextSteps (list of 2-3 actionable strings)
- perQuestion (list matching questions: questionNumber, score (0..100), feedback, modelAnswer)
"""
    raw = _call_gemini_text(prompt, response_mime_type="application/json")
    if raw:
        try:
            parsed = _extract_json_block(raw)
            if isinstance(parsed, dict) and "overallScore" in parsed:
                overall = max(0, min(100, int(parsed["overallScore"])))
                tech = max(0, min(100, int(parsed.get("technicalScore", overall))))
                delivery = max(0, min(100, int(parsed.get("deliveryScore", overall))))
                per_q_map = {
                    int(item.get("questionNumber", 0)): item
                    for item in (parsed.get("perQuestion") or [])
                    if isinstance(item, dict)
                }
                enriched_questions = []
                for q in questions:
                    num = int(q.get("questionNumber", 0))
                    ev = per_q_map.get(num, {})
                    q_copy = dict(q)
                    q_copy["score"] = max(0, min(100, int(ev.get("score", overall))))
                    q_copy["feedback"] = str(ev.get("feedback") or "Evaluated against syllabus rubric.")
                    q_copy["modelAnswer"] = str(
                        ev.get("modelAnswer") or f"A strong answer covers invariants, trade-offs, and concrete examples of {q.get('topic')}."
                    )
                    enriched_questions.append(q_copy)

                report = {
                    "readinessLevel": parsed.get("readinessLevel")
                    or ("Placement Ready" if overall >= 78 else "On Track" if overall >= 60 else "Needs Practice"),
                    "executiveSummary": str(parsed.get("executiveSummary") or "Oral viva evaluated."),
                    "strengths": [str(s) for s in (parsed.get("strengths") or [])[:4]],
                    "gaps": [str(g) for g in (parsed.get("gaps") or [])[:4]],
                    "nextSteps": [str(n) for n in (parsed.get("nextSteps") or [])[:4]],
                    "speechMetrics": speech_metrics or {"hasSpeechData": False},
                    "isAiGenerated": True,
                }
                return report, enriched_questions, overall, tech, delivery, True
        except Exception:
            pass

    # Deterministic answer-length & concept coverage rubric when offline/unkeyed
    enriched_questions = []
    q_scores = []
    for q in questions:
        ans = f"{q.get('studentAnswer') or ''} {q.get('studentFollowUpAnswer') or ''}".strip()
        words = len(ans.split())
        score = min(92, max(42, 42 + words * 2)) if words > 0 else 35
        q_scores.append(score)
        q_copy = dict(q)
        q_copy["score"] = score
        q_copy["feedback"] = (
            "Detailed explanation with technical terminology."
            if words >= 20
            else "Brief answer; include concrete edge cases and complexity trade-offs."
        )
        q_copy["modelAnswer"] = (
            f"Explain the architectural goal of {q.get('topic')}, trace the execution flow step-by-step, "
            "and contrast one failure mode against an alternative design."
        )
        enriched_questions.append(q_copy)

    overall = round(sum(q_scores) / max(1, len(q_scores)))
    tech = min(100, overall + 2)
    delivery = max(40, overall - 3)
    readiness = "Placement Ready" if overall >= 78 else "On Track" if overall >= 60 else "Needs Practice"
    report = {
        "readinessLevel": readiness,
        "executiveSummary": (
            f"Completed {len(enriched_questions)} viva questions on {pdf_title} with an overall rubric score of {overall}%."
        ),
        "strengths": [
            f"Engaged across {len(enriched_questions)} structured topics in {pdf_title}.",
            "Maintained clear question-by-question response progression.",
        ],
        "gaps": [
            "Deepen quantitative complexity and failure-recovery explanations."
            if overall < 80
            else "Refine concise executive framing under timed follow-ups."
        ],
        "nextSteps": [
            f"Review core sections in {pdf_title} and re-attempt weak subtopics.",
            "Practice 60-second structured verbal explanations with concrete trade-offs.",
        ],
        "speechMetrics": speech_metrics or {"hasSpeechData": False},
        "isAiGenerated": False,
    }
    return report, enriched_questions, overall, tech, delivery, False


def answer_knowledge_query(
    doc_id: str, doc_title: str, extracted_text: str, key_topics: list[str], query: str, mode: str
) -> dict[str, Any]:
    """Retrieval-grounded Knowledge Assistant scoped to one authorized document."""
    chunks = [c.strip() for c in extracted_text.split("\n\n") if c.strip()]
    query_terms = {w.lower() for w in re.findall(r"[a-zA-Z0-9]{3,}", query)}
    scored_chunks: list[tuple[int, str]] = []
    for chunk in chunks:
        lower = chunk.lower()
        hits = sum(1 for t in query_terms if t in lower)
        scored_chunks.append((hits, chunk))
    scored_chunks.sort(key=lambda pair: pair[0], reverse=True)
    top_chunks = [c for hits, c in scored_chunks[:3] if hits > 0] or chunks[:2]

    citations = []
    for idx, chunk in enumerate(top_chunks):
        page_match = re.match(r"^\[Page\s+(\d+)\]", chunk)
        section_label = f"Page {page_match.group(1)}" if page_match else (key_topics[idx % len(key_topics)] if key_topics else f"Section {idx + 1}")
        citations.append(
            {
                "documentId": doc_id,
                "documentTitle": doc_title,
                "sectionLabel": section_label,
                "snippet": chunk[:260],
            }
        )

    prompt = f"""
You are the Codexa Grounded Knowledge Assistant.
Document: {doc_title}
Mode: {mode}
Relevant Excerpts:
{chr(10).join(top_chunks)[:4500]}

Student Question: {query}

Rules:
- Answer ONLY using the provided excerpts.
- If the excerpts do not support the question, say clearly that it is not covered in {doc_title}.
"""
    ai_answer = _call_gemini_text(prompt)
    supported = len(top_chunks) > 0 and (len(query_terms) == 0 or any(hits > 0 for hits, _ in scored_chunks) or mode in {"summary", "quiz"})

    if ai_answer:
        answer_text = ai_answer
        is_ai = True
    elif not supported:
        answer_text = f"The uploaded material '{doc_title}' does not contain direct coverage for '{query}'."
        is_ai = False
    elif mode == "summary":
        answer_text = f"Summary of {doc_title}: " + " ".join(c[:200] for c in top_chunks)
        is_ai = False
    else:
        answer_text = f"Grounded in {doc_title}: " + (top_chunks[0][:380] if top_chunks else "No excerpt available.")
        is_ai = False

    practice_questions = []
    if mode == "quiz":
        topic_name = key_topics[0] if key_topics else doc_title
        practice_questions.append(
            {
                "id": "pq-1",
                "question": f"Which statement best reflects {topic_name} in {doc_title}?",
                "topic": topic_name,
                "sectionLabel": citations[0]["sectionLabel"] if citations else "Overview",
                "options": [
                    f"It defines explicit invariants grounded in {topic_name}.",
                    "It disables validation across distributed nodes.",
                    "It removes all synchronization checkpoints.",
                    "None of the above.",
                ],
                "correctIndex": 0,
                "explanation": f"Derived from {doc_title} ({citations[0]['sectionLabel'] if citations else 'Section 1'}).",
            }
        )

    return {
        "supported": supported,
        "answer": answer_text,
        "citations": citations,
        "practiceQuestions": practice_questions,
        "isAiGenerated": is_ai,
    }


def generate_cohort_brief(batch_name: str, summary_stats: dict[str, Any]) -> dict[str, Any]:
    prompt = f"""
Summarize academic readiness for cohort '{batch_name}' using ONLY these factual metrics:
{json.dumps(summary_stats)}
Provide a concise 3-bullet executive brief and 2 recommended interventions. Return plain text.
"""
    ai_text = _call_gemini_text(prompt)
    return {
        "batch": batch_name,
        "brief": ai_text
        or (
            f"Cohort {batch_name} has {summary_stats.get('totalStudents', 0)} students with "
            f"{summary_stats.get('averageCodeUnderstanding', 0)}% average technical readiness and "
            f"{summary_stats.get('needsPracticeCount', 0)} students flagged for targeted support."
        ),
        "isAiGenerated": bool(ai_text),
    }
