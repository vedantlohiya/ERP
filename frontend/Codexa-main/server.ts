import express, { Request, Response, NextFunction } from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { initialPdfDocuments } from './src/data/initialPdfs';
import {
  AssignedPdfDocument,
  AuditLogEntry,
  FirebaseInterviewSession,
  InterviewTrack,
  KnowledgeCitation,
  KnowledgePracticeQuestion,
} from './src/types/index';

dotenv.config();

export const app = express();
const port = process.env.PORT || 3001;

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// In-memory persistent state (seeded with initial documents)
let pdfDatabase: AssignedPdfDocument[] = [...initialPdfDocuments];
let sessionsDatabase: FirebaseInterviewSession[] = [];
const auditLogs: AuditLogEntry[] = [
  {
    id: 'audit-seed-1',
    timestamp: new Date().toISOString(),
    actorRole: 'admin',
    actorName: 'Dr. Marcus Vance',
    action: 'SYSTEM_INIT',
    target: 'Syllabus Library',
    details: `Seeded ${initialPdfDocuments.length} verified course PDF documents.`,
  },
];

// Memoized document sections and grounded AI caches (invalidated on PDF mutations)
const parsedSectionCache = new Map<
  string,
  { fingerprint: string; sections: { sectionLabel: string; content: string }[] }
>();
const knowledgeResponseCache = new Map<string, any>();

function invalidatePdfCaches(docId?: string) {
  if (docId) {
    parsedSectionCache.delete(docId);
    for (const key of knowledgeResponseCache.keys()) {
      if (key.startsWith(`${docId}:`)) {
        knowledgeResponseCache.delete(key);
      }
    }
  } else {
    parsedSectionCache.clear();
    knowledgeResponseCache.clear();
  }
}

function recordAudit(actorRole: 'admin' | 'student', actorName: string, action: string, target: string, details: string) {
  auditLogs.unshift({
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    actorRole,
    actorName: actorName || 'System',
    action,
    target,
    details,
  });
  if (auditLogs.length > 200) {
    auditLogs.length = 200;
  }
}

// Gemini AI Client helper (strictly server-side)
function getGenAI(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  try {
    return new GoogleGenAI({ apiKey });
  } catch (err) {
    console.warn('Failed to initialize GoogleGenAI on backend:', err);
    return null;
  }
}

function parseJsonResponse<T>(text: string): T | null {
  try {
    const cleaned = text.replace(/^```json/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const role = String(req.headers['x-codexa-role'] || '').toLowerCase();
  if (role !== 'admin') {
    return res.status(403).json({
      error: 'Forbidden: Administrator role is required for this operation.',
    });
  }
  next();
}

function getActorName(req: Request, fallback = 'Faculty Coordinator'): string {
  const raw = String(req.headers['x-codexa-actor'] || '').trim();
  return raw ? raw.slice(0, 80) : fallback;
}

// Ensure academic and assessment API responses are never stale-cached by intermediaries
app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'Codexa AI & Academic Engine',
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    totalPdfs: pdfDatabase.length,
    auditCount: auditLogs.length,
    timestamp: new Date().toISOString(),
  });
});

// Admin: Audit Logs
app.get('/api/admin/audit-logs', requireAdmin, (_req: Request, res: Response) => {
  res.json({ success: true, logs: auditLogs.slice(0, 50) });
});

app.post('/api/admin/audit-logs', requireAdmin, (req: Request, res: Response) => {
  const { action, target, details } = req.body || {};
  if (!action || typeof action !== 'string') {
    return res.status(400).json({ error: 'Invalid audit payload: action is required' });
  }
  recordAudit(
    'admin',
    getActorName(req),
    action.slice(0, 60),
    String(target || 'Console').slice(0, 120),
    String(details || '').slice(0, 300)
  );
  res.json({ success: true, logs: auditLogs.slice(0, 50) });
});

// Admin: List all PDFs
app.get('/api/admin/pdfs', requireAdmin, (_req: Request, res: Response) => {
  res.json(pdfDatabase);
});

// Admin: Generate interview questions ONCE for an uploaded PDF (for Admin review/edit)
app.post('/api/admin/pdfs/generate-questions', requireAdmin, async (req: Request, res: Response) => {
  const { pdfId, pdfTitle, subject, extractedText, keyTopics } = req.body || {};
  if (!extractedText || !String(extractedText).trim()) {
    return res.status(400).json({ error: 'extractedText is required to generate PDF interview questions.' });
  }

  const ai = getGenAI();
  let questions: any[] | null = null;
  if (ai) {
    try {
      const prompt = `You are the lead technical viva examiner at Codexa.
Generate exactly 5 technical interview questions strictly grounded in the assigned PDF syllabus below.
Document: ${pdfTitle || 'Assigned Syllabus'} (${subject || 'Computer Science'})
Key Topics: ${(keyTopics || []).join(', ')}

DOCUMENT TEXT:
"""
${String(extractedText).slice(0, 3500)}
"""

Return ONLY a valid JSON array of 5 objects matching:
[
  { "id": "q1", "questionNumber": 1, "questionText": "...", "topic": "...", "difficulty": "Medium", "contextSnippet": "..." }
]`;
      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const parsed = parseJsonResponse<any[]>(response.text || '');
      if (Array.isArray(parsed) && parsed.length > 0) {
        questions = parsed.slice(0, 5).map((q, idx) => ({
          ...q,
          questionNumber: idx + 1,
          difficulty: q.difficulty === 'Easy' || q.difficulty === 'Hard' ? q.difficulty : 'Medium',
          id: `q-pdf-${Date.now()}-${idx + 1}`,
        }));
      }
    } catch (err) {
      console.warn('Admin PDF question generation Gemini error:', err);
    }
  }

  if (!questions) {
    const topics: string[] = Array.isArray(keyTopics) && keyTopics.length > 0
      ? keyTopics
      : ['Core Architecture', 'Consistency & State', 'Concurrency Control', 'Failure Recovery', 'Performance Trade-offs'];
    questions = Array.from({ length: 5 }).map((_, idx) => {
      const topic = topics[idx % topics.length];
      return {
        id: `q-pdf-${Date.now()}-${idx + 1}`,
        questionNumber: idx + 1,
        questionText: `Based on ${pdfTitle || 'the assigned syllabus'}, explain the core principles, invariants, and trade-offs of "${topic}".`,
        topic,
        difficulty: idx % 2 === 0 ? 'Medium' : 'Hard',
        contextSnippet: `${pdfTitle || 'Syllabus'} · ${topic}`,
      };
    });
  }

  if (pdfId) {
    const existing = pdfDatabase.find((p) => p.id === pdfId);
    if (existing) {
      existing.interviewQuestions = questions;
    }
  }
  recordAudit(
    'admin',
    getActorName(req),
    'PDF_QUESTIONS_GENERATED',
    String(pdfTitle || pdfId || 'PDF Syllabus'),
    `Generated ${questions.length} editable interview questions.`
  );
  res.json({ success: true, questions });
});

// Admin: Upload or create new PDF document
app.post('/api/admin/pdfs', requireAdmin, (req: Request, res: Response) => {
  const newPdf: AssignedPdfDocument = req.body;
  if (!newPdf || typeof newPdf.title !== 'string' || !newPdf.title.trim()) {
    return res.status(400).json({ error: 'Missing PDF document data or title' });
  }

  const existingIdx = pdfDatabase.findIndex((p) => p.id === newPdf.id);
  if (existingIdx >= 0) {
    pdfDatabase[existingIdx] = newPdf;
  } else {
    pdfDatabase.unshift(newPdf);
  }
  invalidatePdfCaches(newPdf.id);
  recordAudit(
    'admin',
    getActorName(req),
    'PDF_SAVED',
    newPdf.title,
    `Assigned to ${(newPdf.assignedBatches || []).join(', ') || 'selected students'}`
  );
  res.json({ success: true, document: newPdf });
});

// Admin: Delete PDF
app.delete('/api/admin/pdfs/:id', requireAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const target = pdfDatabase.find((p) => p.id === id);
  pdfDatabase = pdfDatabase.filter((p) => p.id !== id);
  invalidatePdfCaches(id);
  if (target) {
    recordAudit('admin', getActorName(req), 'PDF_DELETED', target.title, `Removed document ${id}`);
  }
  res.json({ success: true, removedId: id });
});

// Admin: Update assignment for a PDF
app.post('/api/admin/pdfs/:id/assign', requireAdmin, (req: Request, res: Response) => {
  const { id } = req.params;
  const { targetType, assignedBatches, assignedClass, assignedStudentIds } = req.body || {};

  const targetDoc = pdfDatabase.find((p) => p.id === id);
  if (!targetDoc) {
    return res.status(404).json({ error: 'PDF document not found' });
  }

  targetDoc.targetType = targetType || targetDoc.targetType;
  targetDoc.assignedBatches = assignedBatches || targetDoc.assignedBatches;
  targetDoc.assignedClass = assignedClass || targetDoc.assignedClass;
  targetDoc.assignedStudentIds = assignedStudentIds || targetDoc.assignedStudentIds;
  invalidatePdfCaches(id);

  recordAudit(
    'admin',
    getActorName(req),
    'PDF_ASSIGNED',
    targetDoc.title,
    `Target ${targetDoc.targetType}: ${(targetDoc.assignedBatches || []).join(', ')}`
  );
  res.json({ success: true, document: targetDoc });
});

// ==========================================
// STUDENT ACCESS CONTROL & RETRIEVAL HELPERS
// ==========================================

function checkStudentAccess(
  studentId: string,
  studentBatch: string,
  doc: AssignedPdfDocument
): boolean {
  if (!doc) return false;
  if (doc.assignedStudentIds && studentId && doc.assignedStudentIds.includes(studentId)) {
    return true;
  }
  if (
    doc.assignedBatches &&
    ((studentBatch && doc.assignedBatches.includes(studentBatch)) || doc.assignedBatches.includes('all'))
  ) {
    return true;
  }
  return false;
}

interface DocumentSection {
  sectionLabel: string;
  content: string;
  score: number;
}

function splitDocumentIntoSections(doc: AssignedPdfDocument): { sectionLabel: string; content: string }[] {
  const raw = (doc.extractedText || '').trim();
  const fingerprint = `${doc.uploadedAt}:${raw.length}`;
  const cached = parsedSectionCache.get(doc.id);
  if (cached && cached.fingerprint === fingerprint) {
    return cached.sections;
  }

  if (!raw) {
    const empty = [{ sectionLabel: 'Overview', content: doc.summary || doc.title }];
    parsedSectionCache.set(doc.id, { fingerprint, sections: empty });
    return empty;
  }

  const lines = raw.split(/\r?\n/);
  const sections: { sectionLabel: string; content: string }[] = [];
  let currentLabel = 'Overview';
  let currentBuffer: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isHeader = /^(MODULE\s+\d+|SECTION\s+\d+|\d+\.\d+)\b/i.test(trimmed);
    if (isHeader) {
      if (currentBuffer.length > 0) {
        sections.push({ sectionLabel: currentLabel, content: currentBuffer.join('\n') });
        currentBuffer = [];
      }
      currentLabel = trimmed.replace(/:$/, '').slice(0, 90);
      currentBuffer.push(trimmed);
    } else {
      currentBuffer.push(trimmed);
    }
  }

  if (currentBuffer.length > 0) {
    sections.push({ sectionLabel: currentLabel, content: currentBuffer.join('\n') });
  }

  const result = sections.length > 0 ? sections : [{ sectionLabel: 'Document Excerpt', content: raw }];
  parsedSectionCache.set(doc.id, { fingerprint, sections: result });
  return result;
}

const STOP_WORDS = new Set([
  'what', 'when', 'where', 'which', 'how', 'why', 'who', 'the', 'and', 'for', 'with',
  'from', 'into', 'that', 'this', 'does', 'explain', 'define', 'describe', 'about',
  'find', 'tell', 'difference', 'between', 'under', 'are', 'can', 'you', 'your',
]);

function retrieveRelevantSections(doc: AssignedPdfDocument, queryText: string): DocumentSection[] {
  const tokens = queryText
    .toLowerCase()
    .replace(/[^a-z0-9+\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));

  const sections = splitDocumentIntoSections(doc);
  if (tokens.length === 0) {
    return sections.slice(0, 3).map((s) => ({ ...s, score: 1 }));
  }

  const scored = sections.map((sec) => {
    const hay = `${sec.sectionLabel} ${sec.content} ${doc.keyTopics.join(' ')}`.toLowerCase();
    let score = 0;
    for (const token of tokens) {
      if (hay.includes(token)) {
        score += sec.sectionLabel.toLowerCase().includes(token) ? 3 : 2;
      }
    }
    return { ...sec, score };
  });

  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score);
}

// List ALL authorized PDFs for a student
app.get('/api/student/assigned-pdfs', (req: Request, res: Response) => {
  const studentId = String(req.query.studentId || '').trim();
  const studentBatch = String(req.query.batch || '').trim();

  if (!studentId && !studentBatch) {
    return res.status(400).json({ error: 'Missing student authentication parameters (studentId, batch)' });
  }

  const authorizedDocs = pdfDatabase.filter((doc) => checkStudentAccess(studentId, studentBatch, doc));
  res.json({ success: true, documents: authorizedDocs });
});

// Retrieve single assigned PDF
app.get('/api/student/assigned-pdf', (req: Request, res: Response) => {
  const studentId = String(req.query.studentId || '').trim();
  const studentBatch = String(req.query.batch || '').trim();
  const requestedPdfId = String(req.query.pdfId || '').trim();

  if (!studentId && !studentBatch) {
    return res.status(400).json({ error: 'Missing student authentication parameters (studentId, batch)' });
  }

  if (requestedPdfId) {
    const doc = pdfDatabase.find((p) => p.id === requestedPdfId);
    if (!doc) {
      return res.status(404).json({ error: 'Requested document not found' });
    }
    if (!checkStudentAccess(studentId, studentBatch, doc)) {
      return res.status(403).json({
        error: 'Forbidden: You do not have permission to access this assigned document.',
      });
    }
    return res.json({ success: true, document: doc });
  }

  const assigned = pdfDatabase.find((p) => checkStudentAccess(studentId, studentBatch, p));
  if (!assigned) {
    return res.status(404).json({
      error: 'No PDF is currently assigned to your account or batch. Please contact your faculty coordinator.',
    });
  }

  res.json({ success: true, document: assigned });
});

// ==========================================
// PHASE 8: RETRIEVAL-GROUNDED KNOWLEDGE HUB
// ==========================================

app.post('/api/knowledge/ask', async (req: Request, res: Response) => {
  const { studentId, studentBatch, documentId, query, mode = 'qa' } = req.body || {};
  if (!documentId || typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ error: 'documentId and query are required.' });
  }

  const doc = pdfDatabase.find((p) => p.id === documentId);
  if (!doc) {
    return res.status(404).json({ error: 'Study material not found.' });
  }

  if (studentId || studentBatch) {
    if (!checkStudentAccess(String(studentId || ''), String(studentBatch || ''), doc)) {
      return res.status(403).json({
        error: 'Access Denied: You do not have permission to query this document.',
      });
    }
  }

  const normalizedMode = ['qa', 'explain', 'summary', 'locate', 'quiz'].includes(mode) ? mode : 'qa';
  const cacheKey = `${doc.id}:${normalizedMode}:${query.trim().toLowerCase()}`;
  if (normalizedMode !== 'quiz' && knowledgeResponseCache.has(cacheKey)) {
    res.setHeader('X-Codexa-Cache', 'HIT');
    return res.json(knowledgeResponseCache.get(cacheKey));
  }
  res.setHeader('X-Codexa-Cache', 'MISS');

  const sections = splitDocumentIntoSections(doc);
  const relevant =
    normalizedMode === 'summary' || normalizedMode === 'quiz'
      ? sections.slice(0, 4).map((s) => ({ ...s, score: 2 }))
      : retrieveRelevantSections(doc, query);

  if (relevant.length === 0) {
    return res.json({
      success: true,
      supported: false,
      answer: `Not covered in "${doc.title}". Try querying topics from: ${doc.keyTopics.slice(0, 4).join(', ')}.`,
      citations: [] as KnowledgeCitation[],
      practiceQuestions: [] as KnowledgePracticeQuestion[],
      isAiGenerated: false,
    });
  }

  const topSections = relevant.slice(0, 3);
  const citations: KnowledgeCitation[] = topSections.map((s) => ({
    documentId: doc.id,
    documentTitle: doc.title,
    sectionLabel: s.sectionLabel,
    snippet: s.content.slice(0, 240) + (s.content.length > 240 ? '...' : ''),
  }));

  const ai = getGenAI();
  if (ai) {
    try {
      if (normalizedMode === 'quiz') {
        const prompt = `You are a study assistant grounded ONLY in the following course sections from "${doc.title}".
SECTIONS:
${topSections.map((s) => `[${s.sectionLabel}]\n${s.content}`).join('\n\n')}

Generate 3 multiple-choice practice questions testing comprehension of these sections. Focus topic: ${query}.
Return ONLY valid JSON array of 3 items:
[
  {
    "id": "kpq-1",
    "question": "...",
    "topic": "...",
    "sectionLabel": "exact section label from above",
    "options": ["option A", "option B", "option C", "option D"],
    "correctIndex": 0,
    "explanation": "Brief grounded explanation citing the section"
  }
]`;
        const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
        const parsed = parseJsonResponse<KnowledgePracticeQuestion[]>(response.text || '');
        if (Array.isArray(parsed) && parsed.length > 0) {
          return res.json({
            success: true,
            supported: true,
            answer: `Generated ${parsed.length} grounded practice questions from ${doc.title}.`,
            citations,
            practiceQuestions: parsed.slice(0, 4),
            isAiGenerated: true,
          });
        }
      } else {
        const modeInstruction =
          normalizedMode === 'summary'
            ? 'Provide a concise structured summary organized by section headers.'
            : normalizedMode === 'locate'
            ? 'Point the student directly to the relevant sections and key definitions present.'
            : normalizedMode === 'explain'
            ? 'Explain the difficult concept step-by-step using concrete invariants and examples from the sections.'
            : 'Answer the student question directly and accurately.';

        const prompt = `You are Codexa AI Study Assistant.
CRITICAL RULE: Answer STRICTLY using ONLY the retrieved document sections below. If the sections do not contain enough information to answer, state clearly that it is not covered in the assigned material. Cite section names inline in brackets like [MODULE 1].

Document: ${doc.title} (${doc.fileName}, ${doc.pageCount} pages)
Mode: ${normalizedMode} — ${modeInstruction}
Student Query: "${query}"

RETRIEVED SECTIONS:
${topSections.map((s) => `[${s.sectionLabel}]\n${s.content}`).join('\n\n')}

Keep the response crisp, well-structured, and under 220 words.`;

        const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
        const text = response.text?.trim();
        if (text) {
          const payload = {
            success: true,
            supported: true,
            answer: text,
            citations,
            practiceQuestions: [] as KnowledgePracticeQuestion[],
            isAiGenerated: true,
          };
          if (knowledgeResponseCache.size < 150) {
            knowledgeResponseCache.set(cacheKey, payload);
          }
          return res.json(payload);
        }
      }
    } catch (err) {
      console.warn('Backend knowledge/ask Gemini error:', err);
    }
  }

  // Deterministic retrieval-grounded fallback when Gemini API key is not configured on server
  if (normalizedMode === 'quiz') {
    const fallbackQuiz: KnowledgePracticeQuestion[] = doc.keyTopics.slice(0, 3).map((topic, idx) => {
      const sec = sections[idx % sections.length];
      const firstSentence =
        sec.content
          .split(/\r?\n/)
          .find((l) => l.length > 35 && !/^(MODULE|\d+\.)/i.test(l.trim())) || doc.summary;
      return {
        id: `kpq-${doc.id}-${idx + 1}`,
        topic,
        sectionLabel: sec.sectionLabel,
        question: `According to ${sec.sectionLabel} in ${doc.title}, which principle best aligns with ${topic}?`,
        options: [
          firstSentence.slice(0, 120),
          'Guaranteed zero-latency synchronous global broadcast without quorums',
          'Unbounded memory growth skipping write-ahead persistence',
          'Bypassing consistency invariants on single-node restarts',
        ],
        correctIndex: 0,
        explanation: `Grounded in ${sec.sectionLabel} (${doc.fileName}).`,
      };
    });

    return res.json({
      success: true,
      supported: true,
      answer: `Practice questions generated from ${doc.title} (${doc.keyTopics.slice(0, 3).length} topics covered).`,
      citations,
      practiceQuestions: fallbackQuiz,
      isAiGenerated: false,
    });
  }

  if (normalizedMode === 'summary') {
    const bulletSummary = topSections
      .map((s) => `• ${s.sectionLabel}: ${s.content.split(/\r?\n/).slice(1, 3).join(' ').slice(0, 180)}`)
      .join('\n');
    return res.json({
      success: true,
      supported: true,
      answer: `Structured Summary (${doc.title}):\n${bulletSummary}`,
      citations,
      practiceQuestions: [],
      isAiGenerated: false,
    });
  }

  const best = topSections[0];
  return res.json({
    success: true,
    supported: true,
    answer: `From ${doc.title} [${best.sectionLabel}]:\n\n${best.content.slice(0, 480)}${best.content.length > 480 ? '...' : ''}`,
    citations,
    practiceQuestions: [],
    isAiGenerated: false,
  });
});

// ==========================================
// PHASE 9: MULTI-TRACK AI INTERVIEW COACH
// ==========================================

app.post('/api/interview/start', async (req: Request, res: Response) => {
  const {
    studentId,
    studentBatch,
    pdfId,
    extractedText,
    keyTopics,
    pdfTitle,
    savedQuestions,
    track = 'technical',
    subjectTopic,
  } = req.body || {};

  const normalizedTrack: InterviewTrack = ['technical', 'hr', 'subject'].includes(track) ? track : 'technical';
  const doc = pdfId ? pdfDatabase.find((p) => p.id === pdfId) : undefined;

  if (studentId && pdfId && normalizedTrack !== 'hr') {
    if (doc && !checkStudentAccess(String(studentId), String(studentBatch || ''), doc)) {
      return res.status(403).json({
        error: 'Access Denied: You are not authorized to start an interview on this document.',
      });
    }
  }

  // Return saved admin-reviewed questions for PDF interviews without calling Gemini again
  if (normalizedTrack === 'technical') {
    const preSaved =
      (Array.isArray(savedQuestions) && savedQuestions.length > 0 && savedQuestions) ||
      (doc?.interviewQuestions && doc.interviewQuestions.length > 0 && doc.interviewQuestions);
    if (preSaved) {
      return res.json({
        success: true,
        track: normalizedTrack,
        cached: true,
        questions: preSaved,
      });
    }
  }

  const ai = getGenAI();
  if (ai) {
    try {
      let prompt = '';
      if (normalizedTrack === 'hr') {
        prompt = `You are a Principal Campus Placement HR Interviewer at Codexa.
Generate 5 structured behavioral and situational HR interview questions for a graduating engineering student.
Cover ownership, conflict resolution, failure recovery, teamwork under deadlines, and learning agility.
Return ONLY valid JSON array of 5 objects matching:
[
  { "id": "q1", "questionNumber": 1, "questionText": "...", "topic": "Ownership & Accountability", "difficulty": "Medium", "contextSnippet": "STAR Behavioral Rubric" }
]`;
      } else if (normalizedTrack === 'subject') {
        prompt = `You are a Computer Science Technical Subject Examiner.
Subject Focus: ${subjectTopic || pdfTitle || 'Core Computer Science (OS, DBMS, CN, DSA)'}.
Reference Notes (if applicable): ${(extractedText || '').slice(0, 2000)}
Generate 5 progressive subject-level conceptual & trade-off questions.
Return ONLY valid JSON array of 5 objects matching:
[
  { "id": "q1", "questionNumber": 1, "questionText": "...", "topic": "...", "difficulty": "Medium", "contextSnippet": "Subject Core Concept" }
]`;
      } else if (extractedText) {
        prompt = `You are the lead technical viva examiner at Codexa.
Conduct a strict 5-question technical viva voce grounded ONLY in the assigned document below.
Document: ${pdfTitle || 'Assigned Syllabus'}
Topics: ${(keyTopics || []).join(', ')}

DOCUMENT TEXT:
"""
${String(extractedText).slice(0, 3500)}
"""

Return ONLY a valid JSON array of 5 objects matching:
[
  { "id": "q1", "questionNumber": 1, "questionText": "...", "topic": "...", "difficulty": "Medium", "contextSnippet": "..." }
]`;
      }

      if (prompt) {
        const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
        const parsed = parseJsonResponse<any[]>(response.text || '');
        if (Array.isArray(parsed) && parsed.length >= 5) {
          const generated = parsed.slice(0, 5).map((q, idx) => ({
            ...q,
            questionNumber: idx + 1,
            id: `q-${normalizedTrack}-${Date.now()}-${idx + 1}`,
          }));
          if (normalizedTrack === 'technical' && doc) {
            doc.interviewQuestions = generated;
          }
          return res.json({
            success: true,
            track: normalizedTrack,
            cached: false,
            questions: generated,
          });
        }
      }
    } catch (err) {
      console.warn('Backend Gemini error during question generation:', err);
    }
  }

  if (normalizedTrack === 'hr') {
    return res.json({
      success: true,
      track: 'hr',
      questions: [
        {
          id: 'hr-q1',
          questionNumber: 1,
          questionText: 'Tell me about a time a technical decision you advocated for met strong disagreement from a teammate. How did you resolve it?',
          topic: 'Collaboration & Conflict Resolution',
          difficulty: 'Medium',
          contextSnippet: 'STAR Method (Situation, Task, Action, Result)',
        },
        {
          id: 'hr-q2',
          questionNumber: 2,
          questionText: 'Describe a critical bug or missed deadline on a project you owned. What root-cause changes did you put in place afterward?',
          topic: 'Ownership & Postmortem Learning',
          difficulty: 'Medium',
          contextSnippet: 'Accountability Rubric',
        },
        {
          id: 'hr-q3',
          questionNumber: 3,
          questionText: 'How do you prioritize tasks when multiple urgent deliverables or exams compete for your time within 48 hours?',
          topic: 'Prioritization Under Pressure',
          difficulty: 'Easy',
          contextSnippet: 'Execution & Triage',
        },
        {
          id: 'hr-q4',
          questionNumber: 4,
          questionText: 'Tell me about a concept or stack you had to learn from scratch to ship a feature. How did you verify your understanding?',
          topic: 'Learning Agility',
          difficulty: 'Medium',
          contextSnippet: 'Technical Ramp-Up',
        },
        {
          id: 'hr-q5',
          questionNumber: 5,
          questionText: 'What motivates you in an engineering team, and how do you handle ambiguous requirements before writing code?',
          topic: 'Ambiguity & Team Fit',
          difficulty: 'Easy',
          contextSnippet: 'Requirement Discovery',
        },
      ],
    });
  }

  if (normalizedTrack === 'subject') {
    const subj = subjectTopic || 'Data Structures, OS & DBMS';
    return res.json({
      success: true,
      track: 'subject',
      questions: [
        {
          id: 'subj-q1',
          questionNumber: 1,
          questionText: `In ${subj}, explain when a hash index outperforms a B+ Tree index, and why B+ Trees remain preferred for range queries.`,
          topic: `${subj}: Indexing Structures`,
          difficulty: 'Medium',
          contextSnippet: 'Complexity & Access Patterns',
        },
        {
          id: 'subj-q2',
          questionNumber: 2,
          questionText: 'Contrast processes and threads in terms of virtual address space isolation, context-switch cost, and failure blast radius.',
          topic: `${subj}: Concurrency Primitives`,
          difficulty: 'Medium',
          contextSnippet: 'OS Memory & Scheduling',
        },
        {
          id: 'subj-q3',
          questionNumber: 3,
          questionText: 'Walk through the four Coffman conditions for deadlock and how production databases detect or break deadlocks safely.',
          topic: `${subj}: Deadlocks & Recovery`,
          difficulty: 'Hard',
          contextSnippet: 'Concurrency Safety',
        },
        {
          id: 'subj-q4',
          questionNumber: 4,
          questionText: 'How does TCP congestion control (AIMD and slow start) interact with application-level retry storms?',
          topic: `${subj}: Network Transport`,
          difficulty: 'Medium',
          contextSnippet: 'Backoff & Congestion',
        },
        {
          id: 'subj-q5',
          questionNumber: 5,
          questionText: 'Explain ACID Isolation levels and give a concrete anomaly prevented by Serializable Snapshot Isolation over Read Committed.',
          topic: `${subj}: Transaction Isolation`,
          difficulty: 'Hard',
          contextSnippet: 'Write Skew & Anomalies',
        },
      ],
    });
  }

  const fallbackDoc = pdfDatabase.find((p) => p.id === pdfId) || pdfDatabase[0];
  res.json({
    success: true,
    track: 'technical',
    questions: [
      {
        id: 'q1',
        questionNumber: 1,
        questionText:
          'In the Raft consensus protocol, explain how Leader Election prevents split-brain scenarios when election timeouts expire simultaneously across multiple candidate nodes.',
        topic: 'Raft Consensus & Leader Election',
        difficulty: 'Medium',
        contextSnippet: fallbackDoc?.title,
      },
      {
        id: 'q2',
        questionNumber: 2,
        questionText:
          'What is the Log Matching Property in Raft, and what invariant guarantees that committed log entries will never be overwritten or lost during a leader failover?',
        topic: 'Log Replication & Safety Invariants',
        difficulty: 'Hard',
        contextSnippet: fallbackDoc?.title,
      },
      {
        id: 'q3',
        questionNumber: 3,
        questionText:
          'Explain the key limitation of Lamport logical clocks in detecting concurrency, and how Vector Clocks solve this using vector update rules.',
        topic: 'Vector Clocks & Logical Time',
        difficulty: 'Medium',
        contextSnippet: fallbackDoc?.title,
      },
      {
        id: 'q4',
        questionNumber: 4,
        questionText:
          'Why is the Two-Phase Commit (2PC) protocol considered a blocking protocol, and what failure scenario causes participants to remain locked indefinitely?',
        topic: 'Two-Phase Commit Protocol',
        difficulty: 'Medium',
        contextSnippet: fallbackDoc?.title,
      },
      {
        id: 'q5',
        questionNumber: 5,
        questionText:
          'Under the CAP and PACELC theorems, explain why Dynamo-style systems choose PA/EL trade-offs compared to Spanner which selects PC/EC.',
        topic: 'CAP & PACELC Trade-offs',
        difficulty: 'Hard',
        contextSnippet: fallbackDoc?.title,
      },
    ],
  });
});

app.post('/api/interview/follow-up', async (req: Request, res: Response) => {
  const { questionText, topic, studentAnswer, extractedText, track = 'technical' } = req.body || {};

  const ai = getGenAI();
  if (ai && questionText && studentAnswer) {
    try {
      const prompt = `You are a Codexa Interview Coach conducting a ${track} interview.
Question: "${questionText}"
Topic: ${topic}
Candidate Answer: "${studentAnswer}"
${extractedText ? `Reference Material:\n"""\n${String(extractedText).slice(0, 1800)}\n"""` : ''}

Ask a concise, specific follow-up probe (1-2 sentences) asking for measurable outcomes, edge-case handling, or concrete rationale. Output ONLY the question text.`;

      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const text = response.text?.trim();
      if (text) {
        return res.json({ success: true, followUp: text });
      }
    } catch (err) {
      console.warn('Backend follow-up generation error:', err);
    }
  }

  if (track === 'hr') {
    return res.json({
      success: true,
      followUp:
        'Looking back at that situation, what measurable outcome changed after your action, and what would you approach differently today?',
    });
  }

  res.json({
    success: true,
    followUp:
      'What specific failure condition or edge case could break that approach under load, and how would you validate recovery?',
  });
});

app.post('/api/interview/report', async (req: Request, res: Response) => {
  const { pdfId, pdfTitle, studentName, questions, track = 'technical', speechMetrics } = req.body || {};
  const doc = pdfDatabase.find((p) => p.id === pdfId) || pdfDatabase[0];

  const hasActualSpeechData = Boolean(
    speechMetrics &&
      speechMetrics.hasSpeechData === true &&
      typeof speechMetrics.spokenWordCount === 'number' &&
      speechMetrics.spokenWordCount > 0 &&
      typeof speechMetrics.durationSeconds === 'number' &&
      speechMetrics.durationSeconds >= 3
  );

  const computedWpm = hasActualSpeechData
    ? Math.max(40, Math.min(240, Math.round((speechMetrics.spokenWordCount / speechMetrics.durationSeconds) * 60)))
    : undefined;

  const deliverySnapshot = hasActualSpeechData
    ? {
        hasSpeechData: true,
        wordsPerMinute: computedWpm,
        spokenWordCount: speechMetrics.spokenWordCount,
        durationSeconds: speechMetrics.durationSeconds,
        cadence:
          computedWpm && computedWpm >= 115 && computedWpm <= 155
            ? 'Measured pace'
            : computedWpm && computedWpm > 155
            ? 'Brisk pace — add short pauses between key claims'
            : 'Slow deliberate pace',
        fillerWords: `${speechMetrics.spokenWordCount} spoken words captured`,
        articulationClarity: `Captured over ${speechMetrics.durationSeconds}s voice session`,
      }
    : {
        hasSpeechData: false,
        cadence: 'Not measured (text input)',
        fillerWords: 'Speech microphone not used',
        articulationClarity: 'Written responses only — no audio telemetry',
      };

  const ai = getGenAI();
  if (ai && Array.isArray(questions) && questions.length > 0) {
    try {
      const prompt = `You are the Principal Interview Coach for Codexa (${track} track).
Evaluate candidate ${studentName || 'Student'} on "${pdfTitle || doc?.title || 'Interview Practice'}".
STRICT INTEGRITY RULES:
- Base critique strictly on what the candidate actually wrote/spoke in the transcript.
- Provide specific, actionable strengths, weaknesses, and concrete model answers (not generic filler).
- Do NOT fabricate numeric speech cadence data; evaluate content structure cleanly.

TRANSCRIPT:
${JSON.stringify(questions, null, 2)}

REFERENCE GROUNDING TEXT:
"""
${(doc?.extractedText || '').slice(0, 2800)}
"""

Return ONLY valid JSON:
{
  "overallScore": 80,
  "technicalUnderstandingScore": 82,
  "speakingDeliveryScore": 78,
  "documentGroundingScore": 81,
  "strengths": ["specific strength 1", "specific strength 2"],
  "weaknesses": ["specific actionable gap 1", "specific actionable gap 2"],
  "answerCorrections": [
    {
      "questionNumber": 1,
      "questionText": "...",
      "studentResponse": "...",
      "studentFollowUpResponse": "...",
      "critique": "Specific feedback referencing candidate's answer",
      "modelAnswer": "Concrete stronger phrasing / STAR or technical answer",
      "groundedSourceTip": "Targeted follow-up drill or document section",
      "score": 82
    }
  ],
  "improvementTips": ["Actionable next drill 1", "Actionable next drill 2", "Actionable next drill 3"],
  "recommendedStudyTopics": ["Topic 1", "Topic 2"]
}`;

      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const parsed = parseJsonResponse<any>(response.text || '');
      if (parsed && typeof parsed.overallScore === 'number') {
        return res.json({
          success: true,
          report: {
            ...parsed,
            deliveryMetrics: deliverySnapshot,
          },
        });
      }
    } catch (e) {
      console.warn('Backend report generation error:', e);
    }
  }

  // Honest, transcript-derived deterministic evaluation fallback (zero fake WPM)
  const items = Array.isArray(questions) ? questions : [];
  const corrections = items.map((q: any) => {
    const ans = (q.studentAnswer || '').trim();
    const followUp = (q.studentFollowUpAnswer || '').trim();
    const wc = `${ans} ${followUp}`.split(/\s+/).filter(Boolean).length;
    const score = wc >= 45 ? 88 : wc >= 25 ? 80 : wc >= 10 ? 70 : 52;
    const critique =
      wc === 0
        ? 'No response recorded for this prompt. Complete a focused follow-up drill before advancing.'
        : wc < 20
        ? `Brief answer (${wc} words). Add concrete mechanism, invariant, or measurable outcome.`
        : `Covered ${wc} words addressing ${q.topic || 'the prompt'}. Strengthen with explicit failure-mode or complexity bounds.`;

    const modelAnswer =
      normalizedModelAnswer(track, q.topic, q.questionText, doc?.title || 'Assigned Syllabus');

    return {
      questionNumber: q.questionNumber,
      questionText: q.questionText,
      studentResponse: ans || '(No answer submitted)',
      studentFollowUpResponse: followUp || undefined,
      critique,
      modelAnswer,
      groundedSourceTip: q.contextSnippet
        ? `Drill "${q.topic}" referencing ${q.contextSnippet}`
        : `Practice a targeted 60-second drill on ${q.topic || 'this topic'}`,
      score,
    };
  });

  const avg = Math.round(
    corrections.reduce((acc: number, c: any) => acc + c.score, 0) / (corrections.length || 1)
  );
  const lowest = [...corrections].sort((a: any, b: any) => a.score - b.score)[0];

  res.json({
    success: true,
    report: {
      overallScore: avg,
      technicalUnderstandingScore: Math.min(95, Math.max(45, avg + 1)),
      speakingDeliveryScore: hasActualSpeechData ? Math.min(95, Math.max(55, avg - 2)) : Math.min(90, Math.max(55, avg - 4)),
      documentGroundingScore: track === 'hr' ? avg : Math.min(96, Math.max(50, avg)),
      strengths: [
        `Completed ${corrections.filter((c: any) => c.studentResponse !== '(No answer submitted)').length} of ${corrections.length} prompts in ${track.toUpperCase()} track.`,
        'Maintained structured progression across main prompt and follow-up probe.',
      ],
      weaknesses: [
        lowest
          ? `Lowest score on Q${lowest.questionNumber} (${lowest.score}/100): expand concrete mechanics and trade-offs.`
          : 'Expand responses with measurable constraints and failure recovery steps.',
        hasActualSpeechData
          ? 'Keep explanations structured around Claim -> Mechanism -> Trade-off within 120–150 WPM.'
          : 'Try voice capture mode on your next session to measure live speaking pace.',
      ],
      answerCorrections: corrections,
      improvementTips: [
        track === 'hr'
          ? 'Quantify impact in every STAR story (metric, timeframe, or concrete team change).'
          : 'State time/space complexity or failure invariants before detailing implementation steps.',
        lowest
          ? `Re-practice Q${lowest.questionNumber} targeting at least 35 structured words per response.`
          : 'Verify edge cases on state transitions before finalizing your explanation.',
      ],
      recommendedStudyTopics:
        track === 'hr'
          ? ['STAR Behavioral Framing', 'Conflict & Ownership Postmortems']
          : (doc?.keyTopics || []).slice(0, 3),
      deliveryMetrics: deliverySnapshot,
    },
  });
});

function normalizedModelAnswer(
  track: string,
  topic: string | undefined,
  _questionText: string,
  docTitle: string
): string {
  if (track === 'hr') {
    return `Structured STAR example for ${topic || 'behavioral prompt'}: State the concrete team constraint in 1 sentence (Situation/Task), isolate your individual technical decision and trade-off (Action), and close with a verifiable metric or team process improvement (Result).`;
  }
  return `Strong response for ${topic || 'this topic'} (${docTitle}): Lead with the core correctness invariant, state the coordination or complexity trade-off under failure/scale, and anchor to one concrete workload boundary.`;
}

// ==========================================
// PHASE 7 & 10: COMPASS, PROJECT REVIEW, PAPER GEN, REPORT SUMMARY
// ==========================================

app.post('/api/compass/explain', async (req: Request, res: Response) => {
  const { studentName, competencies, strengths, skillGaps } = req.body || {};
  if (!Array.isArray(competencies)) {
    return res.status(400).json({ error: 'Invalid compass payload: competencies array required.' });
  }

  const ai = getGenAI();
  if (ai) {
    try {
      const prompt = `You are Codexa Compass Academic Advisor.
Analyze ONLY the verified competency evidence provided below for ${studentName || 'this student'}.
STRICT RULES:
- Never fabricate scores, dates, or assessments that are not present in the JSON below.
- Explain why the identified skill gaps matter and connect each suggested next step to a concrete competency and evidence gap.
- Keep it concise (under 140 words), practical, and grounded.

COMPETENCIES & EVIDENCE:
${JSON.stringify(competencies, null, 2)}

VERIFIED STRENGTHS: ${JSON.stringify(strengths || [])}
VERIFIED GAPS: ${JSON.stringify(skillGaps || [])}`;

      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const explanation = response.text?.trim();
      if (explanation) {
        return res.json({
          success: true,
          explanation,
          isAiGenerated: true,
          disclaimer: 'AI-generated advisory synthesized from your recorded evidence. Not a formal academic grade.',
        });
      }
    } catch (err) {
      console.warn('Compass explain error:', err);
    }
  }

  const scored = competencies.filter((c: any) => typeof c.score === 'number');
  const lowest = [...scored].sort((a: any, b: any) => a.score - b.score)[0];
  const unmeasured = competencies.filter((c: any) => c.score === null);

  let deterministicText = '';
  if (lowest) {
    deterministicText = `Your lowest recorded competency is ${lowest.name} (${lowest.score}% across ${lowest.evidence?.length || 0} evidence record${lowest.evidence?.length === 1 ? '' : 's'}). Completing the next recommended activity adds direct evidence to rebalance your placement profile.`;
  } else if (unmeasured.length > 0) {
    deterministicText = `No verified scores exist yet for ${unmeasured.map((u: any) => u.name).join(', ')}. Complete a practice viva, coding exam, or Knowledge Hub quiz to establish your baseline.`;
  } else {
    deterministicText = 'All competencies have baseline evidence recorded. Focus on maintaining consistency across live exams and technical vivas.';
  }

  res.json({
    success: true,
    explanation: deterministicText,
    isAiGenerated: false,
    disclaimer: 'Advisory generated from your recorded Codexa evidence. Not a formal academic grade.',
  });
});

app.post('/api/admin/papers/generate-questions', requireAdmin, async (req: Request, res: Response) => {
  const { subject, topic, count = 2, marksEach = 25 } = req.body || {};
  const questionCount = Math.min(3, Math.max(1, Number(count) || 2));

  const ai = getGenAI();
  if (ai && (subject || topic)) {
    try {
      const prompt = `Generate ${questionCount} university coding exam problem drafts for ${subject || 'Algorithms'} focusing on ${topic || 'Data Structures & Concurrency'}.
Each question is worth ${marksEach} marks.
Return ONLY a valid JSON array matching:
[
  {
    "title": "Concise Problem Title",
    "marks": ${marksEach},
    "difficulty": "Medium",
    "problemStatement": "Clear problem description with constraints.",
    "constraints": ["1 <= n <= 10^5", "O(n log n) expected"],
    "sampleInputsOutputs": [{ "input": "...", "output": "...", "explanation": "..." }]
  }
]`;
      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const parsed = parseJsonResponse<any[]>(response.text || '');
      if (Array.isArray(parsed) && parsed.length > 0) {
        recordAudit(
          'admin',
          getActorName(req),
          'AI_QUESTIONS_DRAFTED',
          String(subject || topic),
          `Drafted ${parsed.length} exam question(s) for faculty review.`
        );
        return res.json({ success: true, questions: parsed.slice(0, questionCount), isAiGenerated: true });
      }
    } catch (err) {
      console.warn('Paper draft generation error:', err);
    }
  }

  const label = topic || subject || 'Algorithms & Concurrency';
  const draftQuestions = Array.from({ length: questionCount }).map((_, idx) => ({
    title: idx === 0 ? `${label}: Bounded Rate Window` : `${label}: Dependency Cycle Detector`,
    marks: Number(marksEach) || 25,
    difficulty: idx === 0 ? 'Medium' : 'Hard',
    problemStatement:
      idx === 0
        ? `Given timestamped service request events and a sliding window W, determine the maximum burst count per user key without exceeding memory O(K) for ${label}.`
        : `Given N modules and directed dependency edges for ${label}, return a valid build order or detect the minimal failing cycle.`,
    constraints: ['1 <= N <= 10^5', 'Target O(N log N) or O(V + E) time complexity'],
    sampleInputsOutputs: [
      {
        input: idx === 0 ? 'events = [1, 2, 5, 6], W = 3' : 'n = 3, edges = [[0,1],[1,2]]',
        output: idx === 0 ? '2' : '[0, 1, 2]',
        explanation: 'Sample boundary verification case.',
      },
    ],
  }));

  recordAudit(
    'admin',
    getActorName(req),
    'QUESTIONS_DRAFTED',
    String(label),
    `Prepared ${draftQuestions.length} editable draft question(s).`
  );
  res.json({ success: true, questions: draftQuestions, isAiGenerated: false });
});

app.post('/api/admin/reports/summary', requireAdmin, async (req: Request, res: Response) => {
  const { batchLabel, stats, skillGaps } = req.body || {};
  const ai = getGenAI();
  if (ai && stats) {
    try {
      const prompt = `You are an Academic Placement Analyst. Summarize the following verified cohort data for faculty intervention planning (${batchLabel || 'All Batches'}):
Metrics: ${JSON.stringify(stats)}
Observed Gaps: ${JSON.stringify(skillGaps || [])}
Do not invent numbers. Write 3 concise bullet recommendations naming the exact gaps and target metrics.`;
      const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
      const summary = response.text?.trim();
      if (summary) {
        recordAudit('admin', getActorName(req), 'COHORT_SUMMARY_GENERATED', String(batchLabel || 'All Batches'), 'Generated AI cohort summary.');
        return res.json({ success: true, summary, isAiGenerated: true });
      }
    } catch (err) {
      console.warn('Report summary error:', err);
    }
  }

  const topGap = skillGaps?.[0];
  const fallbackSummary = [
    `• Cohort (${batchLabel || 'All Batches'}): ${stats?.readyPct ?? 0}% placement ready across ${stats?.studentCount ?? 0} profiles (Avg Code ${stats?.avgCode ?? 0}%, Avg Delivery ${stats?.avgDelivery ?? 0}%).`,
    topGap
      ? `• Priority Intervention: ${topGap.skill} (${topGap.affectedCount} flagged records under ${topGap.severity} priority). Schedule a targeted Knowledge Hub quiz + viva review.`
      : '• Cohort skill metrics are balanced across current assessments; assign a timed coding paper for longitudinal verification.',
    '• Recommended Action: Review pending Pre-Viva submissions and assign targeted PDF syllabus drills to Needs Practice cohorts.',
  ].join('\n');

  res.json({ success: true, summary: fallbackSummary, isAiGenerated: false });
});

// Save interview session
app.post('/api/interview/sessions', (req: Request, res: Response) => {
  const session: FirebaseInterviewSession = req.body;
  if (!session || !session.id || !session.studentId) {
    return res.status(400).json({ error: 'Invalid interview session payload' });
  }

  const callerRole = String(req.headers['x-codexa-role'] || 'student').toLowerCase();
  const callerId = String(req.headers['x-codexa-user-id'] || session.studentId);
  if (callerRole !== 'admin' && callerId !== session.studentId) {
    return res.status(403).json({ error: 'Forbidden: Cannot save sessions for another student.' });
  }

  const existingIdx = sessionsDatabase.findIndex((s) => s.id === session.id);
  if (existingIdx >= 0) {
    sessionsDatabase[existingIdx] = session;
  } else {
    sessionsDatabase.unshift(session);
  }

  res.json({ success: true, id: session.id, savedAt: new Date().toISOString() });
});

// Retrieve sessions for a student (enforces ownership unless admin)
app.get('/api/interview/sessions', (req: Request, res: Response) => {
  const studentId = String(req.query.studentId || '').trim();
  const callerRole = String(req.headers['x-codexa-role'] || '').toLowerCase();
  const callerId = String(req.headers['x-codexa-user-id'] || '').trim();

  if (callerRole === 'admin') {
    if (!studentId) return res.json(sessionsDatabase);
    return res.json(sessionsDatabase.filter((s) => s.studentId === studentId));
  }

  if (!studentId || (callerId && callerId !== studentId)) {
    return res.status(403).json({ error: 'Forbidden: Cannot inspect another student session history.' });
  }

  res.json(sessionsDatabase.filter((s) => s.studentId === studentId));
});

export function startServer(listenPort = port) {
  return app.listen(listenPort, () => {
    console.log(`[Codexa Server] Running standalone on http://localhost:${listenPort}`);
  });
}

const isMainModule = process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'));
if (isMainModule) {
  startServer();
}
