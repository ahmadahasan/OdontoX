const ApiError = require("../../utils/ApiError");
const sequelize = require("../../config/db");
const { ChatSession, Message } = require("../../models");
const { createXray } = require("../xrays/xray.service");
const { runAnalysisPipeline } = require("../ai/ai.service");
const { getLatestReportForXray } = require("../reports/report.service");
const { buildMockAgentReply } = require("../ai/agent.service");
const {
  insertMessageRecord,
  listMessagesBySessionId,
} = require("../messages/message.store");
const { isProductionDetection } = require("../ai/detection-constants");

const CHAT_CHANNEL = "support";
const DEFAULT_CHAT_TITLE = "New chat";
const PLACEHOLDER_TITLE_PATTERN = /^(new chat|chat \d+)$/i;

// Phase 2: chat-history window builder.
// Filters to text messages only, optionally excludes a specific message id
// (used to drop the just-inserted user turn so it isn't duplicated alongside
// the explicit `query` field), takes the last `maxMessages`, then enforces a
// `maxChars` budget by trimming oldest entries first. The Python /ai/chat-rag
// endpoint has its own MAX_HISTORY_TURNS=8 cap as a second guard.
const HISTORY_MAX_MESSAGES = 16;
const HISTORY_MAX_CHARS = 12000;
const RECOMMENDATION_TYPE = "xray_recommendations";

const MEDICATION_PATTERN =
  /\b(amoxicillin|augmentin|ibuprofen|paracetamol|acetaminophen|aspirin|naproxen|diclofenac|metronidazole|clindamycin|azithromycin|antibiotic|antibiotics|painkiller|painkillers|analgesic|prescription|prescribe|dose|dosage|mg|ml|tablet|capsule|pill)\b|(?:دواء|أدوية|مضاد|مضادات|مسكن|مسكنات|جرعة|وصفة|حبوب|حبة|قرص|كبسولة|ملغ|مليلتر)/i;
const DOSAGE_PATTERN =
  /\b\d+\s*(mg|ml|g|mcg|tablet|tablets|pill|pills|capsule|capsules)\b|\b\d+\s*(ملغ|مغ|مل|مليلتر|حبة|حبوب|قرص|أقراص|كبسولة|كبسولات)\b/i;
const FINAL_DIAGNOSIS_PATTERN =
  /\b(definitely|confirmed diagnosis|final diagnosis|you have|this is)\b|(?:تشخيص نهائي|بالتأكيد|لديك\s|عندك\s)/i;

const buildChatHistoryWindow = (messages, currentUserId, excludeMessageId = null) => {
  const filtered = messages
    .filter((m) =>
      excludeMessageId == null || String(m.id) !== String(excludeMessageId)
    )
    .filter(
      (m) => m.content?.type === "text" && typeof m.content?.text === "string"
    );
  const recent = filtered.slice(-HISTORY_MAX_MESSAGES);

  let total = 0;
  const result = [];
  for (let i = recent.length - 1; i >= 0; i--) {
    const m = recent[i];
    if (total + m.content.text.length > HISTORY_MAX_CHARS && result.length > 0) {
      break;
    }
    result.unshift({
      role: Number(m.sender_id) === Number(currentUserId) ? "user" : "assistant",
      content: m.content.text,
    });
    total += m.content.text.length;
  }
  return result;
};

const sentenceCase = (value) =>
  value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : value;

const buildFallbackTopic = (text) => {
  const stopWords = new Set([
    "a",
    "an",
    "and",
    "are",
    "for",
    "from",
    "help",
    "i",
    "is",
    "it",
    "me",
    "my",
    "of",
    "on",
    "or",
    "please",
    "the",
    "this",
    "to",
    "we",
    "with",
    "you",
  ]);

  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .filter((token) => !stopWords.has(token));

  if (tokens.length === 0) {
    return "Conversation";
  }

  return tokens
    .slice(0, 3)
    .map((token) => (token === "xray" ? "X-ray" : sentenceCase(token)))
    .join(" ");
};

const generateTitleFromIntent = ({ text = "", fallbackVerb = "Review" }) => {
  const segments = text
    .split(/[.!?\n]/)
    .map((segment) => segment.trim())
    .filter(Boolean);

  const preferredSegment =
    segments.find((segment) =>
      /\b(add|analy[sz]e|audit|build|check|create|fix|implement|list|review|show|stop|terminate|update)\b/i.test(
        segment
      )
    ) || segments[segments.length - 1] || text;

  const subjectText = preferredSegment.toLowerCase();

  if (/\bdatabase\b/.test(subjectText) && /\bendpoints?\b/.test(subjectText)) {
    return "Audit database endpoints";
  }

  if (/\bdatabase\b/.test(subjectText) && /\bfeatures?\b/.test(subjectText)) {
    return "Add database features";
  }

  if (/\bproject\b/.test(subjectText) && /\bendpoints?\b/.test(subjectText)) {
    return "List project endpoints";
  }

  if (/\b(endpoints?)\b/.test(subjectText)) {
    return "List project endpoints";
  }

  if (/\b(terminate|kill|stop)\b/.test(subjectText) && /\bprocess(?:es)?\b/.test(subjectText)) {
    return "Terminate processes";
  }

  if (/\bx[\s-]?ray\b/.test(subjectText)) {
    return "Analyze dental X-ray";
  }

  const verbMatch = subjectText.match(
    /\b(audit|add|analy[sz]e|build|check|create|fix|implement|list|review|show|stop|terminate|update)\b/
  );
  const verb = verbMatch ? sentenceCase(verbMatch[1].replace("analyse", "analyze")) : fallbackVerb;
  const topic = buildFallbackTopic(preferredSegment.replace(verbMatch?.[0] || "", " "));

  return `${verb} ${topic}`.trim();
};

const getChatSession = async ({ chatId, userId }) => {
  const session = await ChatSession.findOne({
    where: {
      id: chatId,
      type: "ai",
      patient_id: userId,
      status: "active",
    },
  });

  if (!session) {
    throw new ApiError(404, "Chat not found or access denied");
  }

  return session;
};

const toChatSummary = async (session) => {
  const updatedAt = session.last_message_at || session.created_at;
  const messageCount = await Message.count({
    where: {
      session_id: session.id,
    },
  });

  return {
    id: Number(session.id),
    title: session.title || `Chat ${session.id}`,
    created_at: session.created_at,
    updated_at: updatedAt,
    is_pinned: Boolean(session.is_pinned),
    is_empty: messageCount === 0,
  };
};

const detectRecommendationLanguage = (language) =>
  String(language || "").toLowerCase() === "ar" ? "ar" : "en";

const formatConfidence = (confidence) => {
  const value = Number(confidence);
  if (!Number.isFinite(value)) return null;
  return `${Math.round(value * 100)}%`;
};

const conditionLabel = (finding) =>
  String(finding?.condition_name || finding?.class_name || "finding").trim() || "finding";

const CONDITION_RULES = [
  {
    key: "caries",
    match: /(caries|cavity|decay|تسوس)/i,
    en: {
      label: "possible tooth decay",
      noticedSingle: "Possible tooth decay was detected in one area.",
      noticedMultiple: "Possible tooth decay was detected in multiple areas.",
      priority: "Dental visit recommended soon",
      next: [
        "Book a dental checkup soon so the area can be examined and confirmed.",
        "Avoid delaying a dental visit if you have pain, sensitivity, or food getting stuck.",
      ],
      care: [
        "Brush your teeth 3 times daily, especially after meals when possible.",
        "Reduce sugary foods and drinks, and avoid frequent snacking.",
      ],
      dentist: [
        "See a dentist soon if there is pain, sensitivity, or a visible dark spot.",
        "Seek urgent care if swelling, fever, or severe pain appears.",
      ],
    },
    ar: {
      label: "احتمال وجود تسوس",
      noticedSingle: "ظهر احتمال وجود تسوس في منطقة واحدة.",
      noticedMultiple: "ظهر احتمال وجود تسوس في أكثر من منطقة.",
      priority: "يُنصح بزيارة طبيب الأسنان قريبًا",
      next: [
        "احجز فحصًا قريبًا عند طبيب الأسنان حتى يتم التأكد من المنطقة.",
        "لا تؤجل الزيارة إذا كان لديك ألم أو حساسية أو تعلق للطعام بين الأسنان.",
      ],
      care: [
        "نظف أسنانك 3 مرات يوميًا، خصوصًا بعد الوجبات عندما يكون ذلك ممكنًا.",
        "قلل السكريات والمشروبات المحلاة وتجنب تكرار الوجبات الخفيفة.",
      ],
      dentist: [
        "راجع طبيب الأسنان قريبًا إذا كان هناك ألم أو حساسية أو بقعة داكنة واضحة.",
        "اطلب رعاية عاجلة إذا ظهر تورم أو حرارة أو ألم شديد.",
      ],
    },
  },
  {
    key: "filling",
    match: /(fill|restoration|حشو|حشوة|حشوات)/i,
    en: {
      label: "existing dental filling",
      noticedSingle: "An existing dental filling was detected.",
      noticedMultiple: "Existing dental fillings were detected and may need routine follow-up.",
      priority: "Routine follow-up",
      next: [
        "Ask your dentist to check old, rough, broken, or uncomfortable fillings.",
        "Mention any pain while chewing or new sensitivity around the filled area.",
      ],
      care: [
        "Keep the area around the filling clean with careful brushing and daily cleaning between teeth.",
        "Avoid biting very hard foods on that tooth if it feels uncomfortable.",
      ],
      dentist: [
        "Schedule a routine check if the filling feels comfortable.",
        "Book sooner if chewing pain, sensitivity, rough edges, or food trapping appears.",
      ],
    },
    ar: {
      label: "حشوة أسنان موجودة",
      noticedSingle: "ظهرت حشوة أسنان موجودة.",
      noticedMultiple: "ظهرت حشوات أسنان موجودة وقد تحتاج إلى متابعة دورية.",
      priority: "متابعة روتينية",
      next: [
        "اطلب من طبيب الأسنان فحص الحشوات القديمة أو الخشنة أو المكسورة أو المزعجة.",
        "اذكر للطبيب أي ألم عند المضغ أو حساسية جديدة حول منطقة الحشوة.",
      ],
      care: [
        "حافظ على نظافة المنطقة حول الحشوة بالفرشاة والتنظيف اليومي بين الأسنان.",
        "تجنب قضم الأطعمة القاسية جدًا على ذلك السن إذا كان يزعجك.",
      ],
      dentist: [
        "حدد فحصًا روتينيًا إذا كانت الحشوة مريحة.",
        "احجز موعدًا أقرب إذا ظهر ألم عند المضغ أو حساسية أو حواف خشنة أو تعلق للطعام.",
      ],
    },
  },
  {
    key: "root_canal",
    match: /(root\s*canal|endodont|rct|عصب|جذر)/i,
    en: {
      label: "previously treated tooth or root canal area",
      noticedSingle: "A previously treated tooth or root canal area was detected.",
      noticedMultiple: "Previously treated teeth or root canal areas were detected.",
      priority: "Follow-up recommended",
      next: [
        "Ask your dentist to evaluate the previously treated tooth and compare it with your symptoms.",
        "Watch for swelling, pain, tenderness, or sensitivity around that area.",
      ],
      care: [
        "Keep the area clean with gentle brushing and daily cleaning between teeth.",
        "Avoid chewing very hard foods on that side if it hurts.",
      ],
      dentist: [
        "Schedule a dental evaluation if the tooth is painful or tender.",
        "Seek urgent care if swelling, fever, or spreading pain appears.",
      ],
    },
    ar: {
      label: "سن معالج سابقًا أو منطقة علاج عصب",
      noticedSingle: "ظهرت منطقة لسن معالج سابقًا أو علاج عصب.",
      noticedMultiple: "ظهرت مناطق لأسنان معالجة سابقًا أو علاج عصب.",
      priority: "يُنصح بالمتابعة",
      next: [
        "اطلب من طبيب الأسنان تقييم السن المعالج سابقًا ومقارنته بالأعراض لديك.",
        "راقب وجود تورم أو ألم أو حساسية حول تلك المنطقة.",
      ],
      care: [
        "حافظ على نظافة المنطقة بفرشاة لطيفة وتنظيف يومي بين الأسنان.",
        "تجنب المضغ على أطعمة قاسية جدًا في ذلك الجانب إذا كان مؤلمًا.",
      ],
      dentist: [
        "حدد تقييمًا عند طبيب الأسنان إذا كان السن مؤلمًا أو حساسًا عند الضغط.",
        "اطلب رعاية عاجلة إذا ظهر تورم أو حرارة أو ألم ينتشر.",
      ],
    },
  },
  {
    key: "impacted",
    match: /(impacted|impaction|wisdom|مطمور|منطمر|ضرس عقل)/i,
    en: {
      label: "possible impacted tooth",
      noticedSingle: "A possible impacted tooth was detected.",
      noticedMultiple: "Possible impacted teeth were detected.",
      priority: "Follow-up recommended",
      next: [
        "Consult a dentist or orthodontist for evaluation and monitoring.",
        "Avoid pressure on the painful area if it feels sore.",
      ],
      care: [
        "Keep the area as clean as possible, especially behind the last molars.",
        "Use gentle brushing around the gum area if it is tender.",
      ],
      dentist: [
        "Book an evaluation if there is jaw discomfort, pressure, or repeated gum irritation.",
        "Seek care quickly if swelling, severe pain, limited mouth opening, or jaw discomfort appears.",
      ],
    },
    ar: {
      label: "احتمال وجود سن مطمور",
      noticedSingle: "ظهر احتمال وجود سن مطمور.",
      noticedMultiple: "ظهر احتمال وجود أكثر من سن مطمور.",
      priority: "يُنصح بالمتابعة",
      next: [
        "استشر طبيب الأسنان أو أخصائي التقويم للتقييم والمتابعة.",
        "تجنب الضغط على المنطقة المؤلمة إذا كانت مزعجة.",
      ],
      care: [
        "حافظ على نظافة المنطقة قدر الإمكان، خصوصًا خلف الأضراس الأخيرة.",
        "نظف بلطف حول اللثة إذا كانت المنطقة حساسة.",
      ],
      dentist: [
        "احجز تقييمًا إذا كان هناك انزعاج في الفك أو ضغط أو التهاب متكرر في اللثة.",
        "اطلب الرعاية بسرعة إذا ظهر تورم أو ألم شديد أو صعوبة في فتح الفم أو انزعاج في الفك.",
      ],
    },
  },
  {
    key: "periodontal",
    match: /(periodontal|periodontitis|bone\s*loss|gum|calculus|plaque|gingiv|لثة|اللثة|عظم|جير)/i,
    en: {
      label: "possible gum or bone support concern",
      noticedSingle: "A possible gum or bone support concern was detected.",
      noticedMultiple: "Possible gum or bone support concerns were detected.",
      priority: "Follow-up recommended",
      next: [
        "Schedule a dental evaluation to check gum health and bone support.",
        "Tell your dentist if you notice bleeding gums, swelling, bad taste, or loose teeth.",
      ],
      care: [
        "Brush gently around the gumline.",
        "Clean between teeth daily with floss or an interdental brush.",
      ],
      dentist: [
        "Book a dental evaluation if gums bleed, swell, or feel tender.",
        "Seek care soon if a tooth feels loose or gum swelling increases.",
      ],
    },
    ar: {
      label: "احتمال وجود مشكلة في اللثة أو دعم العظم",
      noticedSingle: "ظهر احتمال وجود مشكلة في اللثة أو دعم العظم.",
      noticedMultiple: "ظهرت احتمالات لمشاكل في اللثة أو دعم العظم.",
      priority: "يُنصح بالمتابعة",
      next: [
        "حدد فحصًا عند طبيب الأسنان لتقييم صحة اللثة ودعم العظم.",
        "أخبر طبيبك إذا لاحظت نزيفًا في اللثة أو تورمًا أو طعمًا مزعجًا أو حركة في الأسنان.",
      ],
      care: [
        "نظف بلطف حول خط اللثة.",
        "نظف ما بين الأسنان يوميًا بالخيط أو بفرشاة مخصصة بين الأسنان.",
      ],
      dentist: [
        "احجز تقييمًا إذا كانت اللثة تنزف أو متورمة أو مؤلمة.",
        "راجع الطبيب قريبًا إذا شعرت أن السن يتحرك أو زاد تورم اللثة.",
      ],
    },
  },
];

const DEFAULT_CONDITION_RULE = {
  key: "other",
  en: {
    label: "area that needs dental review",
    noticedSingle: "The AI highlighted one area that should be checked by a dentist.",
    noticedMultiple: "The AI highlighted multiple areas that should be checked by a dentist.",
    priority: "Follow-up recommended",
    next: [
      "Share the report with your dentist and ask what the highlighted area means for you.",
      "Track any pain, swelling, sensitivity, or changes before your visit.",
    ],
    care: [
      "Keep brushing gently twice daily and clean between teeth every day.",
      "Avoid ignoring new or worsening symptoms.",
    ],
    dentist: [
      "Book a dental visit to review the highlighted area.",
      "Seek care sooner if pain, swelling, or bleeding appears.",
    ],
  },
  ar: {
    label: "منطقة تحتاج إلى مراجعة طبيب الأسنان",
    noticedSingle: "أشار الذكاء الاصطناعي إلى منطقة واحدة تحتاج إلى فحص طبيب الأسنان.",
    noticedMultiple: "أشار الذكاء الاصطناعي إلى عدة مناطق تحتاج إلى فحص طبيب الأسنان.",
    priority: "يُنصح بالمتابعة",
    next: [
      "شارك التقرير مع طبيب الأسنان واسأله عن معنى المنطقة المشار إليها بالنسبة لك.",
      "راقب أي ألم أو تورم أو حساسية أو تغيرات قبل الزيارة.",
    ],
    care: [
      "استمر بتنظيف الأسنان بلطف مرتين يوميًا وتنظيف ما بين الأسنان يوميًا.",
      "لا تتجاهل الأعراض الجديدة أو المتزايدة.",
    ],
    dentist: [
      "احجز زيارة لطبيب الأسنان لمراجعة المنطقة المشار إليها.",
      "راجع الطبيب بسرعة أكبر إذا ظهر ألم أو تورم أو نزيف.",
    ],
  },
};

const findConditionRule = (finding) => {
  const label = conditionLabel(finding);
  return CONDITION_RULES.find((rule) => rule.match.test(label)) || DEFAULT_CONDITION_RULE;
};

const groupFindingsByCondition = (findings) => {
  const groups = new Map();
  for (const finding of findings) {
    const rule = findConditionRule(finding);
    const group = groups.get(rule.key) || {
      rule,
      count: 0,
      maxConfidence: null,
      labels: new Set(),
    };
    group.count += 1;
    group.labels.add(conditionLabel(finding));
    const confidence = Number(finding.confidence);
    if (Number.isFinite(confidence)) {
      group.maxConfidence =
        group.maxConfidence === null ? confidence : Math.max(group.maxConfidence, confidence);
    }
    groups.set(rule.key, group);
  }

  return [...groups.values()].sort((a, b) => {
    const confidenceDelta = (b.maxConfidence || 0) - (a.maxConfidence || 0);
    return confidenceDelta || b.count - a.count;
  });
};

const uniqueItems = (items, maxItems) => {
  const seen = new Set();
  const result = [];
  for (const item of items) {
    const normalized = String(item || "").trim();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
    if (result.length >= maxItems) break;
  }
  return result;
};

const summarizeHistoryRoles = (history) =>
  Array.isArray(history) ? history.slice(-2).map((turn) => turn && turn.role ? turn.role : "unknown") : [];

const priorityRank = {
  "Routine follow-up": 1,
  "Follow-up recommended": 2,
  "Dental visit recommended soon": 3,
  "Urgent care if symptoms appear": 4,
  "متابعة روتينية": 1,
  "يُنصح بالمتابعة": 2,
  "يُنصح بزيارة طبيب الأسنان قريبًا": 3,
  "رعاية عاجلة إذا ظهرت أعراض": 4,
};

const selectPriority = (groups, language) => {
  if (groups.length === 0) {
    return language === "ar" ? "متابعة روتينية" : "Routine follow-up";
  }

  const priorities = groups.map((group) => group.rule[language].priority);
  return priorities.reduce((best, current) =>
    (priorityRank[current] || 0) > (priorityRank[best] || 0) ? current : best
  );
};

const confidenceHint = (group, language) => {
  const confidence = formatConfidence(group.maxConfidence);
  if (!confidence || group.count > 3) return "";
  return language === "ar" ? ` أعلى ثقة تقريبًا ${confidence}.` : ` Highest confidence about ${confidence}.`;
};

const sanitizeRecommendationText = (text, language = "en") => {
  let value = String(text || "").trim();

  if (!value) return "";

  if (MEDICATION_PATTERN.test(value) || DOSAGE_PATTERN.test(value)) {
    return language === "ar"
      ? "إذا شعرت بألم أو تورم، تواصل مع طبيب الأسنان للحصول على إرشاد مناسب."
      : "If you have pain or swelling, contact a dentist for appropriate guidance.";
  }

  value = value.replace(FINAL_DIAGNOSIS_PATTERN, language === "ar" ? "قد يشير ذلك إلى" : "may suggest");
  return value;
};

const sanitizeRecommendationPayload = (payload) => {
  const language = detectRecommendationLanguage(payload?.language);
  const sections = (payload.sections || []).map((section) => ({
    ...section,
    title: sanitizeRecommendationText(section.title, language),
    items: (section.items || [])
      .map((item) => sanitizeRecommendationText(item, language))
      .filter(Boolean),
  }));

  return {
    ...payload,
    language,
    sections,
    disclaimer:
      language === "ar"
        ? "هذه التوصيات تساعدك على فهم النتيجة، لكنها لا تغني عن فحص طبيب الأسنان."
        : "These recommendations support—but do not replace—a dentist’s examination.",
  };
};

const assertRecommendationSafe = (payload) => {
  const text = JSON.stringify(payload);
  if (MEDICATION_PATTERN.test(text) || DOSAGE_PATTERN.test(text)) {
    throw new ApiError(500, "Recommendation safety check failed: medication language detected");
  }
  if (FINAL_DIAGNOSIS_PATTERN.test(text)) {
    throw new ApiError(500, "Recommendation safety check failed: final diagnosis language detected");
  }
};

const buildEnglishRecommendations = ({ findings }) => {
  const groups = groupFindingsByCondition(findings);
  const priority = selectPriority(groups, "en");

  if (groups.length === 0) {
    return [
      {
        title: "What the AI noticed",
        items: [
          "AI did not flag high-confidence findings in this X-ray.",
          "A normal-looking AI result can still miss issues that a dentist may notice during an examination.",
        ],
      },
      {
        title: "What you should do next",
        items: [
          "Keep your regular dental checkup schedule.",
          "See a dentist sooner if you notice pain, swelling, bleeding gums, sensitivity, or a broken tooth.",
        ],
      },
      {
        title: "When to see a dentist",
        items: [
          `Priority: ${priority}.`,
          "Book routine preventive care, or sooner if symptoms appear.",
        ],
      },
      {
        title: "How to care for your teeth",
        items: [
          "Brush gently twice daily with fluoride toothpaste.",
          "Clean between teeth daily with floss or an interdental brush.",
          "Limit frequent sugary snacks and drinks.",
        ],
      },
      {
        title: "Important reminders",
        items: [
          "This AI result is supportive information only.",
          "Only a dentist can confirm what the X-ray means after examining you.",
        ],
      },
    ];
  }

  const noticedItems = groups.slice(0, 5).map((group) => {
    const copy = group.rule.en;
    const base = group.count > 1 ? copy.noticedMultiple : copy.noticedSingle;
    return `${base}${confidenceHint(group, "en")}`;
  });

  return [
    {
      title: "What the AI noticed",
      items: noticedItems,
    },
    {
      title: "What you should do next",
      items: uniqueItems(
        [
          `Priority: ${priority}.`,
          ...groups.flatMap((group) => group.rule.en.next),
          "Use this result as a guide for discussion, not as a confirmed clinical conclusion.",
        ],
        6
      ),
    },
    {
      title: "When to see a dentist",
      items: uniqueItems(groups.flatMap((group) => group.rule.en.dentist), 5),
    },
    {
      title: "How to care for your teeth",
      items: uniqueItems(groups.flatMap((group) => group.rule.en.care), 6),
    },
    {
      title: "Important reminders",
      items: [
        "This AI result is supportive information only.",
        "Only a dentist can confirm what the X-ray findings mean after examining you.",
        "Do not start or stop any treatment based only on this AI result.",
      ],
    },
  ];
};

const buildArabicRecommendations = ({ findings }) => {
  const groups = groupFindingsByCondition(findings);
  const priority = selectPriority(groups, "ar");

  if (groups.length === 0) {
    return [
      {
        title: "ما الذي لاحظه الذكاء الاصطناعي",
        items: [
          "لم يرصد الذكاء الاصطناعي ملاحظات عالية الثقة في هذه الأشعة.",
          "حتى إذا بدت النتيجة مطمئنة، قد يلاحظ طبيب الأسنان أمورًا لا تظهر للذكاء الاصطناعي أثناء الفحص.",
        ],
      },
      {
        title: "ماذا يُنصح أن تفعل الآن",
        items: [
          "استمر في مواعيد الفحص الدورية.",
          "راجع طبيب الأسنان مبكرًا إذا ظهر ألم أو تورم أو نزيف في اللثة أو حساسية أو كسر في السن.",
        ],
      },
      {
        title: "متى يجب زيارة طبيب الأسنان",
        items: [
          `الأولوية: ${priority}.`,
          "احجز رعاية وقائية دورية، أو موعدًا أقرب إذا ظهرت أعراض.",
        ],
      },
      {
        title: "كيفية العناية بأسنانك",
        items: [
          "نظف أسنانك بلطف مرتين يوميًا بمعجون يحتوي على الفلورايد.",
          "نظف ما بين الأسنان يوميًا بالخيط أو بفرشاة مخصصة بين الأسنان.",
          "قلل تكرار السكريات والمشروبات المحلاة.",
        ],
      },
      {
        title: "تذكيرات مهمة",
        items: [
          "نتيجة الذكاء الاصطناعي هي معلومات مساعدة فقط.",
          "طبيب الأسنان وحده يستطيع تأكيد معنى الأشعة بعد فحصك.",
        ],
      },
    ];
  }

  const noticedItems = groups.slice(0, 5).map((group) => {
    const copy = group.rule.ar;
    const base = group.count > 1 ? copy.noticedMultiple : copy.noticedSingle;
    return `${base}${confidenceHint(group, "ar")}`;
  });

  return [
    {
      title: "ما الذي لاحظه الذكاء الاصطناعي",
      items: noticedItems,
    },
    {
      title: "ماذا يُنصح أن تفعل الآن",
      items: uniqueItems(
        [
          `الأولوية: ${priority}.`,
          ...groups.flatMap((group) => group.rule.ar.next),
          "استخدم النتيجة كنقطة نقاش مع الطبيب، وليس كنتيجة سريرية مؤكدة.",
        ],
        6
      ),
    },
    {
      title: "متى يجب زيارة طبيب الأسنان",
      items: uniqueItems(groups.flatMap((group) => group.rule.ar.dentist), 5),
    },
    {
      title: "كيفية العناية بأسنانك",
      items: uniqueItems(groups.flatMap((group) => group.rule.ar.care), 6),
    },
    {
      title: "تذكيرات مهمة",
      items: [
        "نتيجة الذكاء الاصطناعي هي معلومات مساعدة فقط.",
        "طبيب الأسنان وحده يستطيع تأكيد معنى ما يظهر في الأشعة بعد فحصك.",
        "لا تبدأ أو توقف أي علاج اعتمادًا على نتيجة الذكاء الاصطناعي فقط.",
      ],
    },
  ];
};

const buildRecommendationPayload = ({ report, findings, language }) => {
  const normalizedLanguage = detectRecommendationLanguage(language);
  const sections =
    normalizedLanguage === "ar"
      ? buildArabicRecommendations({ findings })
      : buildEnglishRecommendations({ findings });

  const payload = sanitizeRecommendationPayload({
    type: RECOMMENDATION_TYPE,
    report_id: Number(report.id),
    xray_id: Number(report.xray_id),
    language: normalizedLanguage,
    sections,
  });

  assertRecommendationSafe(payload);
  return payload;
};

const updateSessionTitleIfNeeded = async ({ session, sourceText, fallbackVerb }) => {
  if (session.title && !PLACEHOLDER_TITLE_PATTERN.test(session.title.trim())) {
    return session.title;
  }

  const nextTitle = generateTitleFromIntent({
    text: sourceText,
    fallbackVerb,
  });

  await session.update({ title: nextTitle });
  return nextTitle;
};

const touchSession = async (session) => {
  await session.update({ last_message_at: new Date() });
};

const createChatSession = async ({ userId, title = DEFAULT_CHAT_TITLE }) => {
  const activeSessions = await ChatSession.findAll({
    where: {
      type: "ai",
      patient_id: userId,
      status: "active",
    },
    order: [
      ["is_pinned", "DESC"],
      ["last_message_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  for (const session of activeSessions) {
    const messageCount = await Message.count({
      where: {
        session_id: session.id,
      },
    });

    if (messageCount === 0) {
      return toChatSummary(session);
    }
  }

  const session = await ChatSession.create({
    type: "ai",
    title: PLACEHOLDER_TITLE_PATTERN.test(title?.trim() || "")
      ? DEFAULT_CHAT_TITLE
      : title?.trim() || DEFAULT_CHAT_TITLE,
    clinic_id: null,
    patient_id: userId,
    dentist_id: null,
    created_at: new Date(),
    last_message_at: new Date(),
    closed_at: null,
    status: "active",
    is_pinned: false,
  });

  return toChatSummary(session);
};

const getUserChats = async (userId) => {
  const sessions = await ChatSession.findAll({
    where: {
      type: "ai",
      patient_id: userId,
      status: "active",
    },
    order: [
      ["is_pinned", "DESC"],
      ["last_message_at", "DESC"],
      ["id", "DESC"],
    ],
  });

  return Promise.all(sessions.map(toChatSummary));
};

const archiveChatSession = async ({ chatId, userId }) => {
  const session = await getChatSession({ chatId, userId });

  await session.update({
    status: "closed",
    closed_at: new Date(),
  });

  return toChatSummary(session);
};

const pinChatSession = async ({ chatId, userId, isPinned }) => {
  const session = await getChatSession({ chatId, userId });

  await session.update({
    is_pinned: Boolean(isPinned),
  });

  return toChatSummary(session);
};

const createMessage = async ({ chatId, userId, content }) => {
  const session = await getChatSession({ chatId, userId });
  await updateSessionTitleIfNeeded({
    session,
    sourceText: content,
    fallbackVerb: "Discuss",
  });

  const message = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: content,
    },
  });

  await touchSession(session);
  return message;
};

const getChatMessages = async ({ chatId, userId }) => {
  await getChatSession({ chatId, userId });
  return listMessagesBySessionId({ sessionId: chatId });
};

const getReportForRecommendation = async ({ chatId, userId, reportId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT
      r.id,
      r.xray_id,
      r.generated_by,
      r.report_text,
      x.patient_id,
      x.session_id,
      x.original_filename,
      x.created_at AS xray_created_at
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    WHERE r.id = :reportId
      AND x.patient_id = :userId
      AND x.session_id = :chatId
    LIMIT 1
    `,
    {
      replacements: {
        reportId,
        userId,
        chatId,
      },
    }
  );

  if (rows.length === 0) {
    throw new ApiError(404, "Report not found for this chat");
  }

  const row = rows[0];
  let payload = {};
  try {
    payload = JSON.parse(row.report_text);
  } catch (_err) {
    payload = {
      summary: row.report_text,
      findings: [],
    };
  }

  return {
    ...row,
    payload,
  };
};

const generateXrayRecommendationsForChat = async ({
  chatId,
  userId,
  reportId,
  language = "en",
}) => {
  const numericReportId = Number(reportId);
  if (!Number.isFinite(numericReportId) || numericReportId <= 0) {
    throw new ApiError(400, "report_id must be a positive integer");
  }

  const session = await getChatSession({ chatId, userId });
  const existingMessages = await listMessagesBySessionId({ sessionId: chatId });
  const existing = existingMessages.find(
    (message) =>
      message.content?.type === RECOMMENDATION_TYPE &&
      Number(message.content?.report_id) === numericReportId
  );

  if (existing) {
    return existing;
  }

  const report = await getReportForRecommendation({
    chatId,
    userId,
    reportId: numericReportId,
  });

  const findings = Array.isArray(report.payload?.findings)
    ? report.payload.findings.filter(isProductionDetection)
    : [];

  const recommendationPayload = buildRecommendationPayload({
    report,
    findings,
    language,
  });

  const message = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: recommendationPayload,
  });

  await touchSession(session);
  return message;
};

const analyzeXray = async ({ chatId, userId, file }) => {
  const session = await getChatSession({ chatId, userId });

  if (!file) {
    throw new ApiError(400, "No image uploaded");
  }

  await updateSessionTitleIfNeeded({
    session,
    sourceText: `analyze dental xray ${file.originalname || ""}`,
    fallbackVerb: "Analyze",
  });

  const xray = await createXray({
    userId,
    file,
    sessionId: chatId,
  });

  const uploadMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "xray_upload",
      xray_id: xray.id,
      filename: xray.original_filename,
    },
  });

  const analysis = await runAnalysisPipeline({
    xray,
    generatedBy: userId,
  });

  const report = analysis.report;

  // Gate #4 (chat DB write): validate every finding one more time before
  // persisting the chat message. Zero-leak policy: if anything slipped past
  // the earlier gates, fail loudly rather than stamp it into the chat log.
  const storedFindings = Array.isArray(report.payload.findings)
    ? report.payload.findings
    : [];
  for (const f of storedFindings) {
    if (!isProductionDetection(f)) {
      throw new ApiError(
        500,
        "AI pipeline integrity error: non-production finding reached chat-message gate"
      );
    }
  }

  const reportMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "analysis_report",
      xray_id: xray.id,
      ai_run_id: analysis.ai_run_id,
      report_id: report.id,
      title: report.payload.title,
      summary: analysis.summary,
      findings: storedFindings,
      // URL-prefix root-cause fix: store relative-to-API paths only.
      // Frontend `toApiUrl` prepends `VITE_API_BASE_URL` (which already ends
      // with `/api`). Embedding `/api/...` here caused `/api/api/...` 404s.
      annotated_image_url: `/reports/${report.id}/annotated-image`,
      pdf_export_url: `/reports/${report.id}/pdf`,
      disclaimer: report.payload.disclaimer,
    },
  });

  const exportMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "analysis_export",
      report_id: report.id,
      annotated_image_url: `/reports/${report.id}/annotated-image`,
      pdf_export_url: `/reports/${report.id}/pdf`,
      note: "You can review the annotated output, download the PDF summary, and continue asking questions about this analysis.",
    },
  });

  await touchSession(session);

  return {
    xray_id: xray.id,
    ai_run_id: analysis.ai_run_id,
    report_id: report.id,
    detections: analysis.detections,
    summary: analysis.summary,
    upload_message: uploadMessage,
    report_message: reportMessage,
    export_message: exportMessage,
  };
};

const createAgentMessage = async ({ chatId, userId, question }) => {
  const session = await getChatSession({ chatId, userId });
  await updateSessionTitleIfNeeded({
    session,
    sourceText: question,
    fallbackVerb: "Discuss",
  });

  const userMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    senderId: userId,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: question,
    },
  });

  const sessionMessages = await listMessagesBySessionId({ sessionId: chatId });
  const analysisMessages = sessionMessages
    .filter((message) => message.content?.type === "analysis_report")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  let detections = [];
  let report = null;

  if (analysisMessages.length > 0) {
    const latestAnalysis = analysisMessages[0];

    if (Array.isArray(latestAnalysis.content.findings)) {
      detections = latestAnalysis.content.findings;
    }

    if (latestAnalysis.content.xray_id) {
      report = await getLatestReportForXray({
        xrayId: latestAnalysis.content.xray_id,
        userId,
      });
    }
  }

  // Phase 2: build chat history window (excluding the just-inserted user turn
  // so it isn't duplicated alongside the explicit `question` field).
  const chatHistory = buildChatHistoryWindow(
    sessionMessages,
    userId,
    userMessage?.id ?? null
  );
  console.info(
    "[Patient Chat] non-stream context",
    {
      chat_id: Number(chatId),
      history_len: chatHistory.length,
      last_roles: summarizeHistoryRoles(chatHistory),
    }
  );

  const assistantReply = await buildMockAgentReply({
    question,
    detections,
    report,
    chatHistory,
  });

  const assistantMessage = await insertMessageRecord({
    channel: CHAT_CHANNEL,
    receiverId: userId,
    sessionId: chatId,
    payload: {
      type: "text",
      text: assistantReply,
      report_id: report?.id || null,
    },
  });

  await touchSession(session);

  return {
    user_message: userMessage,
    assistant_message: assistantMessage,
  };
};

// Shared helper: load the latest analysis context (detections + report) for
// a given chat session. Used by both the JSON assistant-message handler and
// the SSE chat-stream handler so the chatbot has access to the user's last
// X-ray analysis even on the streaming code path.
//
// Fallback order:
//   1. Latest `analysis_report` chat message in this session
//   2. Any report row joined to an xray whose session_id matches this chat
//      (covers edge cases where the message record was lost but the report
//      + detections are still present in the DB).
const findReportByChatSession = async ({ chatId, userId }) => {
  const [rows] = await sequelize.query(
    `
    SELECT r.id AS report_id, r.xray_id
    FROM reports r
    JOIN xrays x ON x.id = r.xray_id
    WHERE x.session_id = :chatId AND x.patient_id = :userId
    ORDER BY r.id DESC
    LIMIT 1
    `,
    { replacements: { chatId, userId } }
  );
  return rows.length ? rows[0] : null;
};

const loadLatestAnalysisForChat = async ({ chatId, userId }) => {
  await getChatSession({ chatId, userId });

  const sessionMessages = await listMessagesBySessionId({ sessionId: chatId });
  const analysisMessages = sessionMessages
    .filter((message) => message.content?.type === "analysis_report")
    .sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

  let detections = [];
  let report = null;

  if (analysisMessages.length > 0) {
    const latestAnalysis = analysisMessages[0];
    if (Array.isArray(latestAnalysis.content.findings)) {
      detections = latestAnalysis.content.findings;
    }
    if (latestAnalysis.content.xray_id) {
      report = await getLatestReportForXray({
        xrayId: latestAnalysis.content.xray_id,
        userId,
      });
    }
  }

  // Fallback: no chat message, but the DB may still hold a report. Use it.
  if (!report) {
    const fallback = await findReportByChatSession({ chatId, userId });
    if (fallback) {
      try {
        report = await getLatestReportForXray({
          xrayId: fallback.xray_id,
          userId,
        });
        if (!detections.length && Array.isArray(report?.payload?.findings)) {
          detections = report.payload.findings;
        }
      } catch (err) {
        console.warn(
          `[AI] DB fallback report lookup failed for chat_id=${chatId}: ${err.message}`
        );
      }
    }
  }

  // Gate: the chatbot must only reason over production-grade findings.
  // Weak/bbox-only detections are stripped here so the RAG call never sees
  // them, even if older rows exist in the DB.
  detections = Array.isArray(detections)
    ? detections.filter(isProductionDetection)
    : [];

  const chatHistory = buildChatHistoryWindow(sessionMessages, userId, null);
  return { detections, report, chatHistory };
};

module.exports = {
  createChatSession,
  getUserChats,
  archiveChatSession,
  pinChatSession,
  createMessage,
  getChatMessages,
  generateXrayRecommendationsForChat,
  analyzeXray,
  createAgentMessage,
  loadLatestAnalysisForChat,
  buildRecommendationPayload,
  sanitizeRecommendationPayload,
  assertRecommendationSafe,
};
