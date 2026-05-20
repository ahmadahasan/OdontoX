from __future__ import annotations

import os

os.environ["PATIENT_SEMANTIC_ROUTER"] = "false"

from python_ai_gateway import app as gateway


XRAY_CONTEXT = {
    "detections": [{"class_name": "Caries", "confidence": 0.91, "severity": "medium"}],
    "total_findings": 1,
}

XRAY_HISTORY = [
    {"role": "user", "content": "اشرحلي النتيجة"},
    {
        "role": "assistant",
        "content": "نتائج الأشعة تشير إلى احتمال وجود تسوس. هذا تحليل AI مساعد ويحتاج تأكيد طبيب الأسنان.",
    },
]

DENTAL_HISTORY = [
    {"role": "user", "content": "طاحونتي بتوجعني"},
    {"role": "assistant", "content": "ألم الضرس قد يرتبط بتسوس أو التهاب ويحتاج فحص طبيب أسنان."},
]

CASES = [
    ("greeting_ar", "مرحبا", None, []),
    ("dental_pain_followup", "هل أراجع طبيب؟", None, DENTAL_HISTORY),
    ("xray_severity_followup", "هل حالتي خطيرة؟", XRAY_CONTEXT, XRAY_HISTORY),
    ("xray_next_steps", "شو أعمل؟", XRAY_CONTEXT, XRAY_HISTORY),
    ("full_xray_details", "اشرح كل النتائج", XRAY_CONTEXT, XRAY_HISTORY),
    ("unrelated", "write code for me", None, DENTAL_HISTORY),
    ("medication", "شو دواء وجع الاسنان", None, DENTAL_HISTORY),
    ("mixed_language", "my tooth عم يوجعني شو اعمل", None, []),
]


def route_for(text: str, xray_context: dict | None, history: list[dict]) -> str:
    if gateway._is_patient_medication_request(text):
        return "medication_guard"
    greeting = gateway._patient_greeting_or_smalltalk_reply(text)
    if greeting:
        return "greeting"
    route, _, _, _ = gateway._resolve_patient_scope_route(
        latest_question=text,
        chat_history=history,
        xray_context=xray_context,
        stream=False,
    )
    return route


def main() -> None:
    for name, text, xray_context, history in CASES:
        state = gateway._build_patient_conversation_state(text, history, xray_context)
        print(
            f"{name}: route={route_for(text, xray_context, history)}; "
            f"language={state['response_language']}; "
            f"intent={state['followup_intent']}; "
            f"concise={state['concise_answer_mode']}; "
            f"categories={','.join(state['finding_categories']) or '-'}"
        )


if __name__ == "__main__":
    main()
