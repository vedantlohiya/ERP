const API_BASE_URL = (import.meta.env.VITE_API_URL || "http://localhost:8000").replace(/\/+$/, "");
const TOKEN_STORAGE_KEY = "codexa_access_token";

let authExpiredListener = null;

export class ApiError extends Error {
  constructor(status, message, fields = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fields = fields;
  }
}

export function getApiBaseUrl() {
  return API_BASE_URL;
}

export function getAuthToken() {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthToken(token) {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export function clearAuthToken() {
  setAuthToken("");
}

export function hasAuthToken() {
  return Boolean(getAuthToken());
}

export function setAuthExpiredHandler(handler) {
  authExpiredListener = handler;
}

async function apiRequest(path, options = {}) {
  const {
    method = "GET",
    body = undefined,
    isFormData = false,
    requiresAuth = true,
    skipAuthExpiry = false,
  } = options;

  const headers = {};
  const token = getAuthToken();

  if (requiresAuth && token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (!isFormData && body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });

  if (response.status === 401 && requiresAuth && !skipAuthExpiry) {
    clearAuthToken();
    if (typeof authExpiredListener === "function") {
      authExpiredListener();
    }
  }

  let payload = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    payload = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const message =
      (payload && (payload.detail || payload.message)) ||
      `Request failed with status ${response.status}`;
    throw new ApiError(response.status, message, payload?.fields || null);
  }

  return payload;
}

export const api = {
  // Health
  health: () => apiRequest("/api/v1/health", { requiresAuth: false }),

  // Auth
  async login(identifier, password) {
    const data = await apiRequest("/api/v1/auth/login", {
      method: "POST",
      body: { identifier, password },
      requiresAuth: false,
      skipAuthExpiry: true,
    });
    if (data?.access_token) {
      setAuthToken(data.access_token);
    }
    return data;
  },

  async register(payload) {
    const data = await apiRequest("/api/v1/auth/register", {
      method: "POST",
      body: payload,
      requiresAuth: false,
      skipAuthExpiry: true,
    });
    if (data?.access_token) {
      setAuthToken(data.access_token);
    }
    return data;
  },

  getMe: () => apiRequest("/api/v1/auth/me"),
  updateMe: (payload) => apiRequest("/api/v1/auth/me", { method: "PATCH", body: payload }),

  // Student
  getStudentDashboard: () => apiRequest("/api/v1/students/dashboard"),
  getAssignedPdfs: () => apiRequest("/api/v1/students/assigned-pdfs"),
  getStudentCompass: () => apiRequest("/api/v1/students/compass"),
  getLeaderboard: () => apiRequest("/api/v1/students/leaderboard"),
  getStudentExams: () => apiRequest("/api/v1/students/exams"),
  submitExam: (payload) => apiRequest("/api/v1/students/exams/submit", { method: "POST", body: payload }),

  // PDF Knowledge Hub & Viva Questions
  listPdfs: () => apiRequest("/api/v1/pdfs"),
  uploadPdf: (formData) =>
    apiRequest("/api/v1/pdfs/upload", { method: "POST", body: formData, isFormData: true }),
  generatePdfQuestions: (payload) =>
    apiRequest("/api/v1/pdfs/generate-questions", { method: "POST", body: payload }),
  updatePdfQuestions: (pdfId, questions) =>
    apiRequest(`/api/v1/pdfs/${encodeURIComponent(pdfId)}/questions`, {
      method: "PUT",
      body: { questions },
    }),
  assignPdf: (pdfId, payload) =>
    apiRequest(`/api/v1/pdfs/${encodeURIComponent(pdfId)}/assign`, {
      method: "POST",
      body: payload,
    }),
  deletePdf: (pdfId) => apiRequest(`/api/v1/pdfs/${encodeURIComponent(pdfId)}`, { method: "DELETE" }),
  askKnowledgeHub: (payload) =>
    apiRequest("/api/v1/knowledge/ask", { method: "POST", body: payload }),

  // AI Interview
  startInterview: (payload) =>
    apiRequest("/api/v1/interviews/start", { method: "POST", body: payload }),
  createFollowUp: (payload) =>
    apiRequest("/api/v1/interviews/follow-up", { method: "POST", body: payload }),
  evaluateInterview: (payload) =>
    apiRequest("/api/v1/interviews/evaluate", { method: "POST", body: payload }),
  listInterviewSessions: (studentId = null) =>
    apiRequest(
      studentId
        ? `/api/v1/interviews/sessions?student_id=${encodeURIComponent(studentId)}`
        : "/api/v1/interviews/sessions"
    ),

  // Recordings
  /**
   * @param {Blob} blob
   * @param {{ sessionId?: string | null; durationSeconds?: number; questionMarkers?: any[] }} [options]
   */
  uploadRecording: (blob, { sessionId = null, durationSeconds = 0, questionMarkers = [] } = {}) => {
    const formData = new FormData();
    formData.append("file", blob, "viva_recording.webm");
    if (sessionId) {
      formData.append("sessionId", sessionId);
    }
    formData.append("durationSeconds", String(Math.max(0, Math.round(durationSeconds))));
    formData.append("questionMarkersJson", JSON.stringify(questionMarkers || []));
    return apiRequest("/api/v1/recordings/upload", {
      method: "POST",
      body: formData,
      isFormData: true,
    });
  },
  listRecordings: (sessionId = null) =>
    apiRequest(
      sessionId
        ? `/api/v1/recordings?session_id=${encodeURIComponent(sessionId)}`
        : "/api/v1/recordings"
    ),
  getRecordingStreamUrl: (recordingId) => {
    const token = getAuthToken();
    const base = `${API_BASE_URL}/api/v1/recordings/${encodeURIComponent(recordingId)}/stream`;
    return token ? `${base}?token=${encodeURIComponent(token)}` : base;
  },

  // Admin
  getAdminStudents: (params = {}) => {
    const query = new URLSearchParams();
    if (params.batch) query.set("batch", params.batch);
    if (params.search) query.set("search", params.search);
    if (params.page) query.set("page", String(params.page));
    if (params.pageSize) query.set("page_size", String(params.pageSize));
    const qs = query.toString();
    return apiRequest(`/api/v1/admin/students${qs ? `?${qs}` : ""}`);
  },
  getAdminBatches: () => apiRequest("/api/v1/admin/batches"),
  getAdminAssessments: () => apiRequest("/api/v1/admin/assessments"),
  reviewAssessment: (assessmentId, payload) =>
    apiRequest(`/api/v1/admin/assessments/${encodeURIComponent(assessmentId)}`, {
      method: "PATCH",
      body: payload,
    }),
  getAdminPapers: () => apiRequest("/api/v1/admin/papers"),
  saveAdminPaper: (paper) =>
    apiRequest("/api/v1/admin/papers", { method: "POST", body: paper }),
  togglePaperRelease: (paperId) =>
    apiRequest(`/api/v1/admin/papers/${encodeURIComponent(paperId)}/toggle-release`, {
      method: "POST",
    }),
  deleteAdminPaper: (paperId) =>
    apiRequest(`/api/v1/admin/papers/${encodeURIComponent(paperId)}`, { method: "DELETE" }),
  getAdminSubmissions: () => apiRequest("/api/v1/admin/submissions"),
  evaluateSubmission: (submissionId, payload) =>
    apiRequest(`/api/v1/admin/submissions/${encodeURIComponent(submissionId)}`, {
      method: "PATCH",
      body: payload,
    }),
  getAdminCompass: (batch = "All") =>
    apiRequest(`/api/v1/admin/compass?batch=${encodeURIComponent(batch)}`),
  generateCohortBrief: (batch = "All") =>
    apiRequest("/api/v1/admin/compass/brief", { method: "POST", body: { batch } }),
  getAdminReports: () => apiRequest("/api/v1/admin/reports"),
  getAuditLogs: () => apiRequest("/api/v1/admin/audit-logs"),

  // Collaboration & Notifications
  getFeedback: (studentId = null) =>
    apiRequest(
      studentId
        ? `/api/v1/feedback?student_id=${encodeURIComponent(studentId)}`
        : "/api/v1/feedback"
    ),
  postFeedback: (payload) =>
    apiRequest("/api/v1/feedback", { method: "POST", body: payload }),
  getNotifications: () => apiRequest("/api/v1/notifications"),
  getUnreadCount: () => apiRequest("/api/v1/notifications/unread-count"),
  markAllNotificationsRead: () =>
    apiRequest("/api/v1/notifications/read-all", { method: "POST" }),
};

export default api;
