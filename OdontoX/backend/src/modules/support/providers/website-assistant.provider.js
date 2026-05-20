const { customerCareChatViaPython } = require("../../../integration/python-ai.client");

const OUT_OF_SCOPE = {
  en: "I can only help with OdontoX website and app questions.",
  ar: "أقدر أساعدك فقط في أسئلة متعلقة بمنصة OdontoX وطريقة استخدامها.",
};

const FEEDBACK_ACK = {
  en: "Thanks for the feedback. I’ve sent it to the OdontoX team to improve the experience.",
  ar: "شكرًا لملاحظتك. تم إرسالها لفريق OdontoX لتحسين التجربة.",
};

const buildWelcomePayload = () => ({
  type: "support_welcome",
  text: "Welcome to OdontoX. I can help with signup, login, AI X-ray analysis, appointments, review requests, password reset, and navigation.",
  suggested_topics: [
    "How do I sign up?",
    "How does AI X-ray analysis work?",
    "How do I request doctor review?",
    "How do I reset my password?",
  ],
});

const detectLanguage = (text) => {
  const value = String(text || "");
  const arabic = (value.match(/[\u0600-\u06FF]/g) || []).length;
  const latin = (value.match(/[A-Za-z]/g) || []).length;
  return arabic > latin ? "ar" : "en";
};

const detectFeedback = (message) => {
  const value = String(message || "").toLowerCase();
  const checks = [
    ["bug", /\b(bug|broken|error|issue|problem|not working|crash|failed|fix)\b/i],
    ["complaint", /\b(bad|terrible|slow|confusing|annoying|wrong|hate|disappointed)\b/i],
    ["suggestion", /\b(should|could you|please add|suggest|improve|feature request|would be better)\b/i],
    ["arabic_feedback", /(مشكلة|خطأ|لا يعمل|بطيء|بطيئة|سيء|صعب|اقتراح|حسّن|تحسين|أضف|مش واضح|مش واضحة|غير واضح|مو واضح)/i],
  ];

  for (const [reason, pattern] of checks) {
    if (pattern.test(value)) {
      return { detected: true, reason };
    }
  }

  return { detected: false, reason: "" };
};

const fallbackReply = (message, language) => {
  const value = String(message || "").toLowerCase();
  if (/password|forgot|reset|كلمة المرور|نسيت/i.test(value)) {
    return language === "ar"
      ? "من صفحة تسجيل الدخول اختر نسيت كلمة المرور، ثم أدخل رمز التحقق لتعيين كلمة جديدة."
      : "Use Forgot Password on the login page, then verify the OTP to set a new password.";
  }
  if (/signup|sign up|register|تسجيل|حساب/i.test(value)) {
    return language === "ar"
      ? "يمكن للمريض إنشاء حساب من صفحة التسجيل. حسابات الأطباء ينشئها المدير ويرسل لهم دعوة."
      : "Patients can sign up directly. Dentist accounts are created by admins through invitations.";
  }
  if (/x-?ray|xray|analysis|ai|أشعة|تحليل|ذكاء/i.test(value)) {
    return language === "ar"
      ? "ارفع الأشعة من مساعد المريض للحصول على نتائج داعمة وتقرير PDF يمكن مراجعته مع طبيب."
      : "Upload an X-ray in the patient AI Assistant to get supportive findings and a PDF report for dentist review.";
  }
  if (/appointment|booking|otp|treatment plan|موعد|حجز|رمز|خطة علاج/i.test(value)) {
    return language === "ar"
      ? "من خطة العلاج اختر موعداً، ثم أكّد الحجز برمز OTP المرسل إلى بريدك."
      : "From Treatment Plan, choose a slot and confirm booking with the OTP sent to your email.";
  }
  if (/review|queue|doctor review|مراجعة|طبيب/i.test(value)) {
    return language === "ar"
      ? "يمكن للمريض طلب مراجعة طبيب من بطاقة تقرير الأشعة، ولا تظهر للطبيب إلا الطلبات الموافق عليها."
      : "Patients request doctor review from the X-ray report card. Dentists only see explicitly requested reviews.";
  }
  return language === "ar"
    ? "أقدر أساعدك في التسجيل، الدخول، تحليل الأشعة، المواعيد، طلب مراجعة طبيب، أو التنقل داخل OdontoX."
    : "I can help with signup, login, X-ray analysis, appointments, review requests, password reset, and navigating OdontoX.";
};

const normalizeHistory = (history) =>
  Array.isArray(history)
    ? history.slice(-6).map((item) => ({
        role: item.role === "assistant" ? "assistant" : "user",
        content: String(item.content || item.text || "").slice(0, 800),
      }))
    : [];

const generateWebsiteAssistantReply = async ({ message, history = [], pageContext = "" }) => {
  const language = detectLanguage(message);
  const fallbackFeedback = detectFeedback(message);

  try {
    const data = await customerCareChatViaPython({
      message,
      history: normalizeHistory(history),
      pageContext: String(pageContext || "").slice(0, 500),
    });

    const responseLanguage = data.language === "ar" || data.language === "en" ? data.language : language;
    const feedbackDetected = Boolean(data.feedback_detected || fallbackFeedback.detected);
    const inScope = data.in_scope !== false || feedbackDetected;
    const text = feedbackDetected
      ? FEEDBACK_ACK[responseLanguage]
      : inScope
      ? String(data.reply || "").trim() || fallbackReply(message, responseLanguage)
      : OUT_OF_SCOPE[responseLanguage];

    return {
      type: "text",
      text,
      in_scope: inScope,
      language: responseLanguage,
      feedback_detected: feedbackDetected,
      feedback_reason: data.feedback_reason || fallbackFeedback.reason || "",
    };
  } catch (error) {
    console.error(
      `[Customer Care] Python customer-care endpoint failed: ${error && error.message}`,
      error && error.stack ? error.stack : ""
    );
    return {
      type: "text",
      text: fallbackFeedback.detected ? FEEDBACK_ACK[language] : fallbackReply(message, language),
      in_scope: true,
      language,
      feedback_detected: fallbackFeedback.detected,
      feedback_reason: fallbackFeedback.reason,
    };
  }
};

module.exports = {
  buildWelcomePayload,
  detectFeedback,
  generateWebsiteAssistantReply,
};
