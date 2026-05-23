// Phase 2: read configuration from central env module instead of process.env.
const { pyAi } = require("../config/env");

const DEFAULT_TIMEOUT_MS = pyAi.timeoutMs;
const DEFAULT_RETRIES = pyAi.retries;
const RETRY_DELAY_BASE_MS = 500;

const PY_AI_BASE_URL = pyAi.baseUrl;

const buildUrl = (path) => `${PY_AI_BASE_URL}${path.startsWith("/") ? path : `/${path}`}`;

const buildHeaders = (extra = {}) => {
  const headers = { "Content-Type": "application/json", ...extra };
  if (pyAi.internalAuthToken) {
    headers["X-Internal-Auth"] = pyAi.internalAuthToken;
  }
  return headers;
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchWithTimeout = async (url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
};

const fetchWithRetry = async (url, options, retries = DEFAULT_RETRIES) => {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetchWithTimeout(url, options);
      if (response.ok || response.status < 500) {
        return response;
      }
      throw new Error(`Server error (${response.status}): ${await response.text()}`);
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        const delay = RETRY_DELAY_BASE_MS * Math.pow(2, attempt);
        console.warn(
          `[AI Client] Attempt ${attempt + 1} failed: ${error.message}. Retrying in ${delay}ms...`
        );
        await sleep(delay);
      }
    }
  }
  throw lastError;
};

const analyzeXrayViaPython = async ({ imagePath }) => {
  const payload = { image_path: imagePath };
  const url = buildUrl("/ai/analyze-xray");
  console.info(`[AI Client] POST ${url} image_path="${imagePath}"`);
  const response = await fetchWithRetry(url, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    // Distinguish route-missing from file-missing/auth/etc.
    //   - FastAPI route 404 → body is exactly {"detail":"Not Found"}
    //   - File 404 from our handler → body starts with {"detail":"Image file not found:
    let kind = `HTTP ${response.status}`;
    if (response.status === 404) {
      try {
        const j = JSON.parse(text);
        const d = String(j.detail || "");
        if (d === "Not Found") kind = "Python route /ai/analyze-xray not registered";
        else if (d.startsWith("Image file not found")) kind = "Python could not locate image";
      } catch (_) { /* leave kind */ }
    } else if (response.status === 401) {
      kind = "Python rejected X-Internal-Auth";
    }
    const err = new Error(
      `Python AI request failed (${response.status} ${kind}) for url=${url}: ${text}`
    );
    err.statusCode = response.status;
    throw err;
  }

  const data = await response.json();
  return data;
};

const analyzeXrayViaPythonMultipart = async ({ imagePath }) => {
  const fs = require("fs");
  const path = require("path");

  const absolutePath = path.isAbsolute(imagePath)
    ? imagePath
    : path.resolve(process.cwd(), imagePath);

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Image file not found: ${absolutePath}`);
  }

  const fileBuffer = fs.readFileSync(absolutePath);
  const fileName = path.basename(absolutePath);
  const blob = new Blob([fileBuffer]);

  const formData = new FormData();
  formData.append("image", blob, fileName);

  const headers = {};
  if (pyAi.internalAuthToken) {
    headers["X-Internal-Auth"] = pyAi.internalAuthToken;
  }

  const response = await fetchWithRetry(buildUrl("/ai/analyze-xray-multipart"), {
    method: "POST",
    headers,
    body: formData,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI multipart request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data;
};

const chatRagViaPython = async ({ query, chatHistory = [], xrayContext = null, convId = null }) => {
  const payload = {
    query,
    chat_history: chatHistory,
    xray_context: xrayContext,
    conv_id: convId,
  };
  const response = await fetchWithRetry(buildUrl("/ai/chat-rag"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI RAG request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data;
};

const chatRagStreamViaPython = async ({ query, chatHistory = [], xrayContext = null, convId = null }) => {
  const payload = {
    query,
    chat_history: chatHistory,
    xray_context: xrayContext,
    conv_id: convId,
  };
  const response = await fetchWithTimeout(buildUrl("/ai/chat-rag/stream"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  }, 60000);

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI RAG stream request failed (${response.status}): ${text}`);
  }

  return response.body;
};

const doctorChatRagViaPython = async ({ query, chatHistory = [], analysisContext = null }) => {
  const payload = {
    query,
    chat_history: chatHistory,
    analysis_context: analysisContext,
  };
  const response = await fetchWithRetry(buildUrl("/ai/doctor-chat-rag"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI doctor RAG request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data;
};

const customerCareChatViaPython = async ({ message, history = [], pageContext = null }) => {
  const payload = {
    message,
    history,
    page_context: pageContext,
  };
  const response = await fetchWithRetry(buildUrl("/ai/customer-care-chat"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI customer care request failed (${response.status}): ${text}`);
  }

  return response.json();
};

const schedulingChatViaPython = async ({
  message,
  patientPhone = null,
  patientName = null,
  bookingGrantToken = null,
  patientLocation = null,
  locationPermissionState = "unknown",
}) => {
  const payload = {
    message,
    patient_phone: patientPhone,
    patient_name: patientName,
    booking_grant_token: bookingGrantToken,
    patient_location: patientLocation,
    location_permission_state: locationPermissionState,
  };
  const response = await fetchWithRetry(buildUrl("/ai/scheduling-agent/api/agent/chat"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI scheduling request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data;
};

const treatmentPlanViaPython = async ({ detections, patientAge = null }) => {
  const payload = {
    detections: detections || [],
    patient_age: patientAge,
  };
  const response = await fetchWithRetry(buildUrl("/ai/treatment-plan"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Python AI treatment plan request failed (${response.status}): ${text}`);
  }

  const data = await response.json();
  return data;
};

module.exports = {
  analyzeXrayViaPython,
  analyzeXrayViaPythonMultipart,
  chatRagViaPython,
  chatRagStreamViaPython,
  doctorChatRagViaPython,
  customerCareChatViaPython,
  schedulingChatViaPython,
  treatmentPlanViaPython,
};
