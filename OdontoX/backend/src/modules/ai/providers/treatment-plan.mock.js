// Mock used when USE_PY_AI_TREATMENT_PLAN_SERVICE=false (dev/local) or when
// ALLOW_MOCK_AI_FALLBACK=true and the Python gateway is unreachable.
//
// Shape MUST mirror the live Python /ai/treatment-plan response — including
// the rich roadmap fields produced by the multi-session planner in
// `python_ai_gateway/app.py`:
//   - estimated_sessions
//   - treatment_phases
//   - session_plan[]
//   - estimated_duration
//   - priority_order
//   - follow_up_requirements
//   - clinical_reasoning
//
// Keep this in lockstep with python_ai_gateway/app.py treatment_plan() so
// frontend consumers see a consistent envelope in both modes.
const generateMockTreatmentPlan = ({ detections, patientAge }) => {
  const condition = detections?.[0]?.condition_name || "normal";
  const today = new Date().toISOString().split("T")[0];
  const isImpacted = /impacted/i.test(condition);
  const conditionAr = isImpacted ? "سن مطمور" : condition === "normal" ? "لا توجد ملاحظات نشطة" : "ملاحظة تحتاج إلى تقييم";
  const title = isImpacted
    ? "Impacted tooth evaluation and treatment discussion"
    : condition === "normal"
      ? "Routine cleaning + checkup"
      : "Dentist evaluation and conservative treatment discussion";
  const steps = isImpacted
    ? ["Clinical examination", "Imaging review and risk assessment", "Discussion of monitoring, referral, or surgical management"]
    : condition === "normal"
      ? ["Comprehensive clinical examination", "Scaling and polishing", "Oral hygiene review"]
      : ["Clinical confirmation of the AI finding", "Treatment options discussion", "Conservative care if clinically appropriate"];
  const followUpNotes = [
    "Monitor pain, swelling, sensitivity, or changes in chewing comfort.",
    "Seek dental care if symptoms worsen or swelling develops.",
    "Additional imaging may be recommended if the dentist needs more detail.",
  ];
  const plan = {
    status: "success",
    ai_report: {
      detected_issue: condition,
      procedures: [title],
      medications: [],
    },
    clinical_report: {
      patient_age: patientAge ?? null,
      overall_risk: 0.0,
      patient_status: "Low Risk",
      findings: [],
    },
    daily_schedule: [
      { date: today, tasks: [`Session 1: ${title}`] },
    ],
    estimated_sessions: 1,
    treatment_phases: ["Maintenance"],
    session_plan: [
      {
        session_number: 1,
        phase: "Maintenance",
        target_condition: condition,
        target_severity: "n/a",
        target_count: detections?.length || 0,
        title,
        steps,
        estimated_minutes: 30,
        suggested_date: today,
        reasoning: "Mock plan — Python gateway is disabled or unavailable. A dentist must confirm any treatment decision.",
      },
    ],
    estimated_duration: "1 day (single visit)",
    priority_order: condition === "normal" ? [] : [`${condition} (n/a)`],
    follow_up_requirements: ["6-month review"],
    follow_up_notes: followUpNotes,
    clinical_reasoning:
      "This is mock content returned because the Python AI gateway is " +
      "disabled or unreachable. Treat the values as placeholders only and confirm with a dentist.",
    disclaimer:
      "This AI-generated treatment plan is supportive information only. A qualified dentist must confirm the findings and treatment decisions.",
  };
  plan.translations = {
    ar: {
      ai_report: {
        detected_issue: conditionAr,
        procedures: [isImpacted ? "تقييم السن المطمور ومناقشة الخيارات" : "تقييم طبيب الأسنان ومناقشة علاج محافظ"],
        medications: [],
      },
      daily_schedule: [{ date: today, tasks: [`الجلسة 1: ${isImpacted ? "تقييم السن المطمور ومناقشة الخيارات" : "تقييم طبيب الأسنان ومناقشة علاج محافظ"}`] }],
      estimated_sessions: plan.estimated_sessions,
      treatment_phases: ["متابعة"],
      session_plan: plan.session_plan.map((session) => ({
        ...session,
        phase: "متابعة",
        target_condition: conditionAr,
        target_severity: "غير منطبق",
        title: isImpacted ? "تقييم السن المطمور ومناقشة الخيارات" : "تقييم طبيب الأسنان ومناقشة علاج محافظ",
        steps: isImpacted
          ? ["فحص سريري", "مراجعة الأشعة وتقييم المخاطر", "مناقشة المراقبة أو الإحالة أو التدبير الجراحي"]
          : ["تأكيد النتيجة سريريًا", "مناقشة الخيارات العلاجية", "رعاية محافظة إذا كانت مناسبة سريريًا"],
        reasoning: "هذه خطة تجريبية لأن بوابة الذكاء الاصطناعي غير مفعلة أو غير متاحة. يجب أن يؤكد طبيب الأسنان أي قرار علاجي.",
      })),
      estimated_duration: "يوم واحد (زيارة واحدة)",
      priority_order: condition === "normal" ? [] : [`${conditionAr} (غير منطبق)`],
      follow_up_requirements: ["مراجعة بعد 6 أشهر"],
      follow_up_notes: [
        "راقب الألم أو التورم أو الحساسية أو تغيرات المضغ.",
        "راجع طبيب الأسنان إذا ساءت الأعراض أو ظهر تورم.",
        "قد يوصي الطبيب بتصوير إضافي إذا احتاج إلى تفاصيل أكثر.",
      ],
      clinical_reasoning: "هذه خطة تجريبية ويجب تأكيدها عند طبيب الأسنان.",
      disclaimer: "هذه الخطة إرشادية وتدعم قرار طبيب الأسنان ولا تُعد تشخيصًا أو قرارًا علاجيًا نهائيًا.",
    },
  };
  return plan;
};

module.exports = {
  generateMockTreatmentPlan,
};
