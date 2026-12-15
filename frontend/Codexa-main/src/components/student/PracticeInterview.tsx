import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Send,
  Volume2,
  VolumeX,
  FileText,
  AlertCircle,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  X,
  Check,
  Activity,
  BookOpen,
  Play,
  Pause,
  Download,
  Bookmark,
} from 'lucide-react';
import {
  Student,
  AssignedPdfDocument,
  InterviewQuestionItem,
  CoachingReport,
  FirebaseInterviewSession,
  InterviewResult,
  InterviewTrack,
  StudentPage,
} from '../../types';
import {
  generateGroundedQuestions,
  generateFollowUpQuestion,
  generateCoachingReport,
} from '../../services/geminiService';
import {
  saveInterviewSessionToFirebase,
  getStoredPdfs,
} from '../../services/firebaseService';
import { api, hasAuthToken } from '../../services/api';
import { cachedAdvisoryRequest } from '../../utils/apiCache';
import { PageHeader } from '../common/PageHeader';
import { EmptyState } from '../common/EmptyState';
import { LoadingState } from '../common/LoadingState';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { StatusBadge } from '../common/StatusBadge';
import { SegmentedTabs } from '../common/SegmentedTabs';
import { FieldLabel, Input, Select, Textarea } from '../common/FormControls';
import { InterviewHistory } from './InterviewHistory';

interface PracticeInterviewProps {
  activeStudent: Student;
  documents?: AssignedPdfDocument[];
  history?: InterviewResult[];
  initialTab?: 'practice' | 'history';
  onViewResult?: (result: InterviewResult) => void;
  onCompleteInterview: (result: InterviewResult) => void;
  onNavigate: (page: StudentPage) => void;
}

type InterviewStage = 'ready' | 'loading-questions' | 'in-progress' | 'generating-report' | 'report-view';

export const PracticeInterview: React.FC<PracticeInterviewProps> = ({
  activeStudent,
  documents = [],
  history = [],
  initialTab = 'practice',
  onViewResult,
  onCompleteInterview,
  onNavigate,
}) => {
  const [activeTab, setActiveTab] = useState<'practice' | 'history'>(initialTab);
  const [authorizedDocs, setAuthorizedDocs] = useState<AssignedPdfDocument[]>([]);
  const [assignedPdf, setAssignedPdf] = useState<AssignedPdfDocument | null>(null);
  const [loadingPdf, setLoadingPdf] = useState(true);
  const [accessError, setAccessError] = useState<string | null>(null);

  const [stage, setStage] = useState<InterviewStage>('ready');
  const [track, setTrack] = useState<InterviewTrack>('technical');
  const [subjectTopic, setSubjectTopic] = useState('Operating Systems, DBMS & Distributed Systems');
  const [questions, setQuestions] = useState<InterviewQuestionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFollowUpPhase, setIsFollowUpPhase] = useState(false);
  const [loadingFollowUp, setLoadingFollowUp] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const [studentInput, setStudentInput] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [cameraActive, setCameraActive] = useState(true);
  const [isTtsSpeaking, setIsTtsSpeaking] = useState(false);
  const [showTextEditor, setShowTextEditor] = useState(false);

  // Client-side Session Self-Review Recording State
  const [recordSessionEnabled, setRecordSessionEnabled] = useState(true);
  const [deviceStatus, setDeviceStatus] = useState<{
    mic: 'ready' | 'unavailable';
    cam: 'ready' | 'unavailable';
  }>({ mic: 'ready', cam: 'ready' });
  const [recordingStatus, setRecordingStatus] = useState<
    'idle' | 'recording' | 'paused' | 'stopped' | 'unsupported'
  >('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [streamMuted, setStreamMuted] = useState(false);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedKind, setRecordedKind] = useState<'video' | 'audio'>('video');
  const [savedClipCount, setSavedClipCount] = useState(0);
  const [clipNotice, setClipNotice] = useState<string | null>(null);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.25 | 1.5>(1);
  const [questionMarkers, setQuestionMarkers] = useState<
    { questionNumber: number; topic: string; timeSec: number }[]
  >([]);

  const [coachingReport, setCoachingReport] = useState<CoachingReport | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>('evaluations');

  const recognitionRef = useRef<any>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<BlobPart[]>([]);
  const recordedMimeTypeRef = useRef<string>('video/webm');
  const recordedUrlRef = useRef<string | null>(null);
  const recordedBlobRef = useRef<Blob | null>(null);
  const videoPlayerRef = useRef<HTMLVideoElement | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const voiceStartTimeRef = useRef<number | null>(null);
  const spokenSecondsRef = useRef<number>(0);
  const spokenWordCountRef = useRef<number>(0);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    let isMounted = true;

    async function loadAssignedDocument() {
      setLoadingPdf(true);
      setAccessError(null);

      // Prefer reactive App documents filtered for student authorization so Admin edits apply immediately
      const localDocs = documents.length > 0 ? documents : getStoredPdfs();
      const localAuthorized = localDocs.filter(
        (doc) =>
          (doc.assignedStudentIds && doc.assignedStudentIds.includes(activeStudent.id)) ||
          (doc.assignedBatches && doc.assignedBatches.includes(activeStudent.batch)) ||
          doc.assignedBatches.includes('all')
      );

      if (localAuthorized.length > 0) {
        if (isMounted) {
          setAuthorizedDocs(localAuthorized);
          setAssignedPdf((prev) =>
            prev ? localAuthorized.find((d) => d.id === prev.id) || localAuthorized[0] : localAuthorized[0]
          );
          setLoadingPdf(false);
        }
        return;
      }

      try {
        const docs = await cachedAdvisoryRequest(
          `assigned-pdfs:${activeStudent.id}:${activeStudent.batch}`,
          async () => {
            if (hasAuthToken()) {
              const apiDocs = await api.getAssignedPdfs();
              if (Array.isArray(apiDocs) && apiDocs.length > 0) {
                return apiDocs as AssignedPdfDocument[];
              }
            }
            const res = await fetch(
              `/api/student/assigned-pdfs?studentId=${encodeURIComponent(
                activeStudent.id
              )}&batch=${encodeURIComponent(activeStudent.batch)}`
            );
            if (res.status === 403) {
              throw new Error('FORBIDDEN');
            }
            if (res.ok) {
              const data = await res.json();
              return (data.documents || []) as AssignedPdfDocument[];
            }
            return null;
          },
          60_000
        );
        if (isMounted && docs && docs.length > 0) {
          setAuthorizedDocs(docs);
          setAssignedPdf(docs[0]);
          setLoadingPdf(false);
          return;
        }
      } catch (err: any) {
        if (err?.message === 'FORBIDDEN' && isMounted) {
          setAccessError('Access Denied: You do not have permission to access this document.');
          setLoadingPdf(false);
          return;
        }
      }

      if (isMounted) {
        setAuthorizedDocs([]);
        setAssignedPdf(null);
        setLoadingPdf(false);
      }
    }

    loadAssignedDocument();
    return () => {
      isMounted = false;
      stopListening();
      stopTts();
      stopCamera();
      if (recordedUrlRef.current) {
        URL.revokeObjectURL(recordedUrlRef.current);
        recordedUrlRef.current = null;
      }
    };
  }, [activeStudent, documents]);

  useEffect(() => {
    let active = true;
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((devices) => {
          if (!active) return;
          const hasMic = devices.some((d) => d.kind === 'audioinput');
          const hasCam = devices.some((d) => d.kind === 'videoinput');
          setDeviceStatus({
            mic: hasMic ? 'ready' : 'unavailable',
            cam: hasCam ? 'ready' : 'unavailable',
          });
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (stage === 'in-progress') {
      interval = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [stage]);

  useEffect(() => {
    let recInterval: ReturnType<typeof setInterval>;
    if (stage === 'in-progress' && recordingStatus === 'recording') {
      recInterval = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => clearInterval(recInterval);
  }, [stage, recordingStatus]);

  useEffect(() => {
    if (stage === 'in-progress' && cameraActive && videoRef.current && cameraStreamRef.current) {
      videoRef.current.srcObject = cameraStreamRef.current;
    }
  }, [stage, cameraActive]);

  const startCameraAndRecorder = async (shouldRecord: boolean) => {
    if (recordedUrlRef.current) {
      URL.revokeObjectURL(recordedUrlRef.current);
      recordedUrlRef.current = null;
      setRecordedUrl(null);
    }
    recordedChunksRef.current = [];
    setRecordingSeconds(0);
    setStreamMuted(false);
    setSavedClipCount(0);
    setClipNotice(null);

    let stream: MediaStream | null = null;
    let hasVideo = false;

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: shouldRecord });
        hasVideo = stream.getVideoTracks().length > 0;
      } catch {
        try {
          if (shouldRecord) {
            stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
          }
        } catch {
          stream = null;
        }
      }
    }

    cameraStreamRef.current = stream;
    setCameraActive(hasVideo);
    if (videoRef.current && stream && hasVideo) {
      videoRef.current.srcObject = stream;
    }

    if (!shouldRecord) {
      setRecordingStatus('idle');
      return;
    }

    if (!stream || typeof MediaRecorder === 'undefined') {
      setRecordingStatus('unsupported');
      return;
    }

    const candidates = hasVideo
      ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
      : ['audio/webm;codecs=opus', 'audio/webm'];
    const supportedMime = candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
    const fallbackMime = hasVideo ? 'video/webm' : 'audio/webm';
    recordedMimeTypeRef.current = supportedMime || fallbackMime;
    setRecordedKind(hasVideo ? 'video' : 'audio');

    try {
      const recorder = new MediaRecorder(
        stream,
        supportedMime ? { mimeType: supportedMime } : undefined
      );
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };
      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingStatus('recording');
    } catch {
      setRecordingStatus('unsupported');
    }
  };

  const stopRecorderAndCollectUrl = (): Promise<Blob | null> => {
    return new Promise((resolve) => {
      const finalizeBlob = () => {
        if (recordedChunksRef.current.length > 0) {
          const blob = new Blob(recordedChunksRef.current, { type: recordedMimeTypeRef.current });
          recordedBlobRef.current = blob;
          const nextUrl = URL.createObjectURL(blob);
          if (recordedUrlRef.current) URL.revokeObjectURL(recordedUrlRef.current);
          recordedUrlRef.current = nextUrl;
          setRecordedUrl(nextUrl);
          return blob;
        }
        return null;
      };

      const recorder = mediaRecorderRef.current;
      if (!recorder || recorder.state === 'inactive') {
        const blob = finalizeBlob();
        setRecordingStatus('stopped');
        resolve(blob);
        return;
      }

      recorder.onstop = () => {
        const blob = finalizeBlob();
        mediaRecorderRef.current = null;
        setRecordingStatus('stopped');
        resolve(blob);
      };

      try {
        recorder.stop();
      } catch {
        mediaRecorderRef.current = null;
        setRecordingStatus('stopped');
        resolve(null);
      }
    });
  };

  const stopCamera = () => {
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    setCameraActive(false);
  };

  const toggleCamera = async () => {
    const stream = cameraStreamRef.current;
    const videoTracks = stream?.getVideoTracks() || [];

    if (cameraActive) {
      videoTracks.forEach((t) => {
        t.enabled = false;
      });
      setCameraActive(false);
      return;
    }

    if (videoTracks.length > 0) {
      videoTracks.forEach((t) => {
        t.enabled = true;
      });
      setCameraActive(true);
      return;
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        const newVideoTrack = camStream.getVideoTracks()[0];
        if (newVideoTrack) {
          if (cameraStreamRef.current) {
            cameraStreamRef.current.addTrack(newVideoTrack);
          } else {
            cameraStreamRef.current = camStream;
          }
          if (videoRef.current && cameraStreamRef.current) {
            videoRef.current.srcObject = cameraStreamRef.current;
          }
          setCameraActive(true);
        }
      } catch {}
    }
  };

  const togglePauseRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    try {
      if (recordingStatus === 'recording' && recorder.state === 'recording') {
        recorder.pause();
        setRecordingStatus('paused');
      } else if (recordingStatus === 'paused' && recorder.state === 'paused') {
        recorder.resume();
        setRecordingStatus('recording');
      }
    } catch {}
  };

  const toggleStreamMute = () => {
    const nextMuted = !streamMuted;
    setStreamMuted(nextMuted);
    cameraStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    if (nextMuted && isListening) {
      stopListening();
    }
  };

  const handleSaveClip = () => {
    if (recordedChunksRef.current.length === 0) {
      setClipNotice('No audio/video captured yet');
      setTimeout(() => setClipNotice(null), 2000);
      return;
    }
    const blob = new Blob(recordedChunksRef.current, { type: recordedMimeTypeRef.current });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `codexa-clip-q${currentIndex + 1}-${Date.now()}.webm`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setSavedClipCount((c) => c + 1);
    setClipNotice(`Saved Q${currentIndex + 1} clip`);
    setTimeout(() => setClipNotice(null), 2500);
  };

  const startListening = () => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setShowTextEditor(true);
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        voiceStartTimeRef.current = Date.now();
        setIsListening(true);
      };
      recognition.onresult = (event: any) => {
        let finalChunk = '';
        let interimChunk = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const text = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalChunk += text + ' ';
          } else {
            interimChunk += text;
          }
        }
        const combined = (finalChunk || interimChunk).trim();
        if (combined) {
          if (finalChunk.trim()) {
            spokenWordCountRef.current += finalChunk.trim().split(/\s+/).filter(Boolean).length;
          }
          setStudentInput((prev) => {
            const trimmed = prev.trim();
            return trimmed ? `${trimmed} ${combined}` : combined;
          });
        }
      };
      recognition.onerror = () => {
        if (voiceStartTimeRef.current) {
          spokenSecondsRef.current += (Date.now() - voiceStartTimeRef.current) / 1000;
          voiceStartTimeRef.current = null;
        }
        setIsListening(false);
      };
      recognition.onend = () => {
        if (voiceStartTimeRef.current) {
          spokenSecondsRef.current += (Date.now() - voiceStartTimeRef.current) / 1000;
          voiceStartTimeRef.current = null;
        }
        setIsListening(false);
      };

      recognition.start();
      recognitionRef.current = recognition;
    } catch {
      setIsListening(false);
    }
  };

  const stopListening = () => {
    if (voiceStartTimeRef.current) {
      spokenSecondsRef.current += (Date.now() - voiceStartTimeRef.current) / 1000;
      voiceStartTimeRef.current = null;
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
      recognitionRef.current = null;
    }
    setIsListening(false);
  };

  const toggleMic = () => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  };

  const speakText = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    stopTts();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.0;
    utterance.pitch = 1.0;
    utterance.onstart = () => setIsTtsSpeaking(true);
    utterance.onend = () => setIsTtsSpeaking(false);
    utterance.onerror = () => setIsTtsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const stopTts = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsTtsSpeaking(false);
  };

  const handleStartInterview = async () => {
    if (!assignedPdf) return;
    setStage('loading-questions');
    stopTts();
    stopListening();
    setElapsedSeconds(0);
    spokenSecondsRef.current = 0;
    spokenWordCountRef.current = 0;

    try {
      const generated = await generateGroundedQuestions(assignedPdf, {
        studentId: activeStudent.id,
        studentBatch: activeStudent.batch,
        track,
        subjectTopic,
      });
      setQuestions(generated);
      setCurrentIndex(0);
      setIsFollowUpPhase(false);
      setStudentInput('');
      setPlaybackRate(1);
      setQuestionMarkers([
        {
          questionNumber: 1,
          topic: generated[0]?.topic || 'Question 1',
          timeSec: 0,
        },
      ]);
      setStage('in-progress');

      await startCameraAndRecorder(recordSessionEnabled);

      if (generated[0]?.questionText) {
        speakText(generated[0].questionText);
      }
    } catch {
      setStage('ready');
    }
  };

  const currentQ = questions[currentIndex];

  const handleSubmitMainAnswer = async () => {
    if (!studentInput.trim() || !assignedPdf || !currentQ) return;
    stopListening();
    stopTts();

    const updatedQuestions = [...questions];
    updatedQuestions[currentIndex] = {
      ...currentQ,
      studentAnswer: studentInput.trim(),
      answeredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setQuestions(updatedQuestions);
    setStudentInput('');
    setLoadingFollowUp(true);

    try {
      const followUpText = await generateFollowUpQuestion(
        assignedPdf,
        currentQ,
        studentInput.trim(),
        track
      );

      updatedQuestions[currentIndex].followUpQuestion = followUpText;
      setQuestions(updatedQuestions);
      setIsFollowUpPhase(true);
      setLoadingFollowUp(false);

      speakText(followUpText);
    } catch {
      setIsFollowUpPhase(true);
      setLoadingFollowUp(false);
    }
  };

  const handleSubmitFollowUpAnswer = async () => {
    if (!assignedPdf || !currentQ) return;
    stopListening();
    stopTts();

    const updatedQuestions = [...questions];
    updatedQuestions[currentIndex] = {
      ...currentQ,
      studentFollowUpAnswer: studentInput.trim() || '(No follow-up response)',
      followUpAnsweredAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setQuestions(updatedQuestions);
    setStudentInput('');
    setIsFollowUpPhase(false);

    if (currentIndex < 4) {
      const nextIdx = currentIndex + 1;
      const markerTime = recordSessionEnabled ? recordingSeconds : elapsedSeconds;
      setQuestionMarkers((prev) => [
        ...prev,
        {
          questionNumber: nextIdx + 1,
          topic: questions[nextIdx]?.topic || `Question ${nextIdx + 1}`,
          timeSec: markerTime,
        },
      ]);
      setCurrentIndex(nextIdx);
      if (questions[nextIdx]?.questionText) {
        speakText(questions[nextIdx].questionText);
      }
    } else {
      await handleCompleteInterviewFlow(updatedQuestions);
    }
  };

  const handleCompleteInterviewFlow = async (finalQuestions: InterviewQuestionItem[]) => {
    if (!assignedPdf) return;
    setStage('generating-report');
    const capturedBlob = await stopRecorderAndCollectUrl();
    stopCamera();
    stopTts();
    stopListening();

    if (capturedBlob && hasAuthToken()) {
      api
        .uploadRecording(capturedBlob, {
          durationSeconds: recordingSeconds,
          questionMarkers: questionMarkers.map((m) => ({
            questionNumber: m.questionNumber,
            topic: m.topic,
            timestampSeconds: m.timeSec,
          })),
        })
        .catch(() => {});
    }

    const totalSpeechSec = Math.round(spokenSecondsRef.current);
    const totalSpokenWords = spokenWordCountRef.current;
    const hasSpeechData = totalSpeechSec >= 3 && totalSpokenWords > 0;

    try {
      const report = await generateCoachingReport(
        assignedPdf,
        finalQuestions,
        activeStudent.name,
        {
          studentId: activeStudent.id,
          track,
          speechMetrics: {
            hasSpeechData,
            durationSeconds: totalSpeechSec,
            spokenWordCount: totalSpokenWords,
          },
        }
      );
      setCoachingReport(report);

      const sessionId = `session-${Date.now()}`;
      const sessionRecord: FirebaseInterviewSession = {
        id: sessionId,
        pdfDocumentId: assignedPdf.id,
        pdfTitle:
          track === 'hr'
            ? 'HR Behavioral Interview'
            : track === 'subject'
            ? `Subject Practice: ${subjectTopic}`
            : assignedPdf.title,
        pdfSubject: assignedPdf.subject,
        track,
        studentId: activeStudent.id,
        studentName: activeStudent.name,
        studentRoll: activeStudent.rollNumber,
        studentBatch: activeStudent.batch,
        startedAt: new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        }),
        completedAt: new Date().toISOString(),
        status: 'completed',
        questions: finalQuestions,
        coachingReport: report,
      };

      await saveInterviewSessionToFirebase(sessionRecord);

      if (!hasAuthToken()) {
        try {
          await fetch('/api/interview/sessions', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-codexa-role': 'student',
              'x-codexa-user-id': activeStudent.id,
            },
            body: JSON.stringify(sessionRecord),
          });
        } catch {}
      }

      const result: InterviewResult = {
        id: sessionId,
        studentId: activeStudent.id,
        projectId: assignedPdf.id,
        projectTitle: sessionRecord.pdfTitle,
        date: 'Today',
        mode: 'standard',
        overallScore: report.overallScore,
        codeUnderstandingScore: report.technicalUnderstandingScore,
        speakingDeliveryScore: report.speakingDeliveryScore,
        questionsAnswered: finalQuestions.filter((q) => Boolean(q.studentAnswer?.trim())).length,
        totalQuestions: finalQuestions.length || 5,
        strengths: report.strengths,
        areasToImprove: report.weaknesses,
        recommendedPracticeTopics: report.recommendedStudyTopics,
        answers: finalQuestions.map((q, idx) => ({
          questionId: q.id,
          questionText: q.questionText,
          mode: 'standard',
          studentAnswer: q.studentAnswer || '',
          feedback: report.answerCorrections[idx]?.critique || 'Evaluated against rubric.',
          codeUnderstandingScore:
            report.answerCorrections[idx]?.score || report.technicalUnderstandingScore,
          speakingDeliveryScore: report.speakingDeliveryScore,
        })),
        deliveryMetrics: {
          hasSpeechData: Boolean(report.deliveryMetrics.hasSpeechData),
          structure: report.deliveryMetrics.cadence,
          pace:
            report.deliveryMetrics.hasSpeechData && report.deliveryMetrics.wordsPerMinute
              ? `${report.deliveryMetrics.wordsPerMinute} WPM`
              : 'Text response',
          pauses: report.deliveryMetrics.articulationClarity,
          fillerWords: report.deliveryMetrics.fillerWords,
        },
      };

      onCompleteInterview(result);
      setStage('report-view');
    } catch {
      setStage('ready');
    }
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const formatRecTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handlePlaybackSpeed = (rate: 1 | 1.25 | 1.5) => {
    setPlaybackRate(rate);
    const player = videoPlayerRef.current || audioPlayerRef.current;
    if (player) {
      player.playbackRate = rate;
    }
  };

  const handleSeekToMarker = (timeSec: number) => {
    const player = videoPlayerRef.current || audioPlayerRef.current;
    if (player) {
      player.currentTime = timeSec;
      player.play().catch(() => {});
    }
  };

  if (loadingPdf) {
    return <LoadingState label="Loading assigned syllabus..." />;
  }

  if (accessError || !assignedPdf) {
    return (
      <div className="max-w-lg mx-auto">
        <EmptyState
          icon={<AlertCircle className="w-5 h-5 text-[#DC2626]" />}
          title={accessError || `No syllabus assigned to ${activeStudent.batch}`}
          action={
            <Button onClick={() => onNavigate('overview')}>Return to Overview</Button>
          }
        />
      </div>
    );
  }

  if (stage === 'ready' || stage === 'loading-questions') {
    if (activeTab === 'history' && onViewResult) {
      return (
        <div className="space-y-3.5">
          <PageHeader
            title="Interview Prep"
            actions={
              <SegmentedTabs
                value={activeTab}
                onChange={setActiveTab}
                options={[
                  { id: 'practice', label: 'Practice' },
                  { id: 'history', label: `History (${history.length})` },
                ]}
              />
            }
          />
          <InterviewHistory
            history={history}
            onViewResult={onViewResult}
            onNavigate={(page) => {
              if (page === 'practice') setActiveTab('practice');
              else onNavigate(page);
            }}
            embedded
          />
        </div>
      );
    }

    return (
      <div className="space-y-3.5">
        <PageHeader
          title="Interview Prep"
          actions={
            <div className="flex flex-wrap items-center gap-2">
              {onViewResult && (
                <SegmentedTabs
                  value={activeTab}
                  onChange={setActiveTab}
                  options={[
                    { id: 'practice', label: 'Practice' },
                    { id: 'history', label: `History (${history.length})` },
                  ]}
                />
              )}
              <Button
                size="sm"
                onClick={handleStartInterview}
                disabled={stage === 'loading-questions'}
              >
                {stage === 'loading-questions' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Preparing...</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start Interview</span>
                  </>
                )}
              </Button>
            </div>
          }
        />

        <Card padding="sm" className="space-y-3.5">
          <div className="space-y-2 border-b border-[#E2E8F0] pb-3">
            <FieldLabel className="mb-0">Interview Track</FieldLabel>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'technical', label: 'Technical Viva', sub: assignedPdf.subject },
                  { id: 'subject', label: 'Subject Concepts', sub: 'OS, DBMS, CN, DSA' },
                  { id: 'hr', label: 'HR Behavioral', sub: 'STAR & situational prompts' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTrack(item.id)}
                  className={`p-2.5 text-left rounded-md border transition-colors cursor-pointer ${
                    track === item.id
                      ? 'border-[#2563EB] bg-[#EFF6FF]/60 text-[#1D4ED8]'
                      : 'border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <p className="text-[13px] font-semibold">{item.label}</p>
                  <p className="type-meta mt-0.5 truncate">{item.sub}</p>
                </button>
              ))}
            </div>

            {track === 'subject' && (
              <div className="pt-1">
                <FieldLabel>Focus Subject</FieldLabel>
                <Input
                  type="text"
                  value={subjectTopic}
                  onChange={(e) => setSubjectTopic(e.target.value)}
                />
              </div>
            )}
              <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-[#F1F5F9]">
                <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={recordSessionEnabled}
                    onClick={() => setRecordSessionEnabled((prev) => !prev)}
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                      recordSessionEnabled
                        ? 'bg-[#183653] border-[#183653]'
                        : 'bg-[#E2E8F0] border-[#CBD5E1]'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        recordSessionEnabled ? 'translate-x-4' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                  <span className="text-xs font-medium text-[#0F172A]">
                    Record session for self-review
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    {deviceStatus.mic === 'ready' ? (
                      <Mic className="w-3 h-3 text-[#15803D]" />
                    ) : (
                      <MicOff className="w-3 h-3 text-[#94A3B8]" />
                    )}
                    <span>Mic {deviceStatus.mic === 'ready' ? 'Ready' : 'Check'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]">
                    {deviceStatus.cam === 'ready' ? (
                      <Video className="w-3 h-3 text-[#15803D]" />
                    ) : (
                      <VideoOff className="w-3 h-3 text-[#94A3B8]" />
                    )}
                    <span>Camera {deviceStatus.cam === 'ready' ? 'Ready' : 'Audio Only'}</span>
                  </span>
                </div>
              </div>
          </div>

          {track !== 'hr' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded bg-[#F1F5F9] border border-[#E2E8F0] text-[#183653] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    {authorizedDocs.length > 1 ? (
                      <Select
                        value={assignedPdf.id}
                        onChange={(e) => {
                          const found = authorizedDocs.find((d) => d.id === e.target.value);
                          if (found) setAssignedPdf(found);
                        }}
                        aria-label="Select assigned syllabus PDF"
                        className="w-full max-w-md"
                      >
                        {authorizedDocs.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.title}
                          </option>
                        ))}
                      </Select>
                    ) : (
                      <h2 className="type-section-title truncate">{assignedPdf.title}</h2>
                    )}
                    <p className="type-meta tabular-nums mt-0.5">
                      {assignedPdf.fileName} · {assignedPdf.interviewQuestions?.length || 5} prepared Qs · {assignedPdf.pageCount}p
                    </p>
                  </div>
                </div>
                <span className="type-meta">Batch {activeStudent.batch}</span>
              </div>

              <p className="type-body">{assignedPdf.summary}</p>

              <div>
                <h3 className="type-card-title mb-2">Topics</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {assignedPdf.keyTopics.map((topic, i) => (
                    <div
                      key={i}
                      className="px-2.5 py-1.5 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-xs text-[#334155] truncate"
                    >
                      {topic}
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1">
              <h2 className="type-section-title">HR &amp; Behavioral Practice</h2>
              <p className="type-body">
                Five behavioral scenarios covering team conflict, accountability, deadline triage, and requirement ambiguity using structured STAR evaluation.
              </p>
            </div>
          )}
        </Card>
      </div>
    );
  }

  if (stage === 'generating-report') {
    return (
      <div className="max-w-lg mx-auto">
        <LoadingState label="Generating evaluation report..." />
      </div>
    );
  }

  if (stage === 'in-progress' && currentQ) {
    const isPartnerSpeaking = isTtsSpeaking;
    const studentInitials = activeStudent.name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2);

    return (
      <div className="max-w-4xl mx-auto">
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3 bg-white">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <h2 className="type-card-title truncate">
                  {assignedPdf.title.split('(')[0].trim()}
                </h2>
                <span className="text-xs font-medium text-[#475569] tabular-nums shrink-0">
                  Question {currentIndex + 1} of 5
                </span>
              </div>
              <div className="flex items-center gap-1" aria-label={`Question ${currentIndex + 1} of 5`}>
                {[0, 1, 2, 3, 4].map((step) => (
                  <div
                    key={step}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      step < currentIndex
                        ? 'bg-[#183653]'
                        : step === currentIndex
                        ? 'bg-[#2563EB]'
                        : 'bg-[#E2E8F0]'
                    }`}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-1 text-xs font-medium font-mono tabular-nums bg-[#F8FAFC] border border-[#E2E8F0] rounded-md text-[#0F172A]">
                {formatTime(elapsedSeconds)}
              </span>
              <button
                type="button"
                onClick={() =>
                  isTtsSpeaking
                    ? stopTts()
                    : speakText(
                        isFollowUpPhase && currentQ.followUpQuestion
                          ? currentQ.followUpQuestion
                          : currentQ.questionText
                      )
                }
                className="p-1.5 rounded-md border border-[#E2E8F0] text-[#475569] hover:text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer"
                title={isTtsSpeaking ? 'Mute voice' : 'Read aloud'}
              >
                {isTtsSpeaking ? (
                  <Volume2 className="w-4 h-4 text-[#2563EB]" />
                ) : (
                  <VolumeX className="w-4 h-4" />
                )}
              </button>
              <StatusBadge status={currentQ.difficulty} />
            </div>
          </div>

          <div className="p-4 bg-[#F8FAFC] grid grid-cols-1 md:grid-cols-12 gap-3.5 items-center">
            <div className="md:col-span-5 flex flex-col items-center justify-center py-4">
              <div className="relative flex items-center justify-center w-24 h-24">
                {isPartnerSpeaking && (
                  <>
                    <span className="absolute inset-0 rounded-full border-2 border-[#2563EB]/30 animate-ping" />
                    <span className="absolute inset-2 rounded-full border border-[#2563EB]/45 animate-pulse" />
                  </>
                )}
                <div
                  className={`relative w-16 h-16 rounded-full border-2 flex items-center justify-center bg-white transition-colors ${
                    isPartnerSpeaking ? 'border-[#2563EB]' : 'border-[#CBD5E1]'
                  }`}
                >
                  <div className="w-12 h-12 rounded-full bg-[#0F172A] text-white flex items-center justify-center font-semibold text-sm">
                    AI
                  </div>
                </div>
              </div>

              <div className="mt-2.5 inline-flex items-center px-2.5 py-0.5 bg-white border border-[#E2E8F0] rounded text-xs text-[#475569]">
                <span>
                  {isPartnerSpeaking
                    ? 'Speaking'
                    : isListening
                    ? 'Listening'
                    : 'Ready'}
                </span>
              </div>
            </div>

            <div className="md:col-span-7">
              <div className="w-full h-48 sm:h-52 rounded-xl overflow-hidden border border-[#CBD5E1] bg-[#F1F5F9] relative shadow-xs">
                {cameraActive ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100 bg-[#0F172A]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-[#475569] px-4">
                    <div className="w-11 h-11 rounded-full bg-white border border-[#CBD5E1] flex items-center justify-center text-xs font-semibold text-[#0F172A]">
                      {studentInitials}
                    </div>
                    <span className="text-xs font-medium text-[#475569] mt-2">
                      Camera Off — Audio Only
                    </span>
                  </div>
                )}

                {/* Top-left REC pill with pulsing dot + timer */}
                {recordSessionEnabled && (recordingStatus === 'recording' || recordingStatus === 'paused') && (
                  <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#0F172A]/85 text-white text-[11px] font-medium font-mono tabular-nums">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        recordingStatus === 'recording'
                          ? 'bg-[#DC2626] animate-pulse'
                          : 'bg-[#F59E0B]'
                      }`}
                    />
                    <span>{recordingStatus === 'recording' ? 'REC' : 'PAUSED'}</span>
                    <span>{formatRecTime(recordingSeconds)}</span>
                  </div>
                )}

                {/* Top-right You + Audio Equalizer */}
                <div className="absolute top-2.5 right-2.5 px-2 py-0.5 bg-[#0F172A]/80 rounded-md text-[11px] text-white flex items-center gap-1.5">
                  <span>You</span>
                  {!streamMuted && (isListening || recordingStatus === 'recording') && (
                    <span className="inline-flex items-end gap-0.5 h-2.5" aria-label="Audio level">
                      <span className="w-0.5 h-1.5 bg-[#60A5FA] rounded-full animate-pulse" />
                      <span className="w-0.5 h-2.5 bg-[#60A5FA] rounded-full animate-pulse" />
                      <span className="w-0.5 h-1 bg-[#60A5FA] rounded-full animate-pulse" />
                    </span>
                  )}
                </div>

                {clipNotice && (
                  <div className="absolute bottom-11 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded bg-[#0F172A]/90 text-white text-[11px] font-medium whitespace-nowrap">
                    {clipNotice}
                  </div>
                )}

                {/* Bottom Overlay Recording Controls */}
                <div className="absolute inset-x-0 bottom-0 px-2.5 py-1.5 bg-[#0F172A]/85 border-t border-white/10 flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1">
                    {recordSessionEnabled && (recordingStatus === 'recording' || recordingStatus === 'paused') && (
                      <button
                        type="button"
                        onClick={togglePauseRecording}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
                        title={recordingStatus === 'recording' ? 'Pause recording' : 'Resume recording'}
                      >
                        {recordingStatus === 'recording' ? (
                          <Pause className="w-3 h-3" />
                        ) : (
                          <Play className="w-3 h-3" />
                        )}
                        <span>{recordingStatus === 'recording' ? 'Pause' : 'Resume'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={toggleStreamMute}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
                      title={streamMuted ? 'Unmute microphone' : 'Mute microphone'}
                    >
                      {streamMuted ? (
                        <MicOff className="w-3 h-3 text-[#FCA5A5]" />
                      ) : (
                        <Mic className="w-3 h-3" />
                      )}
                      <span>{streamMuted ? 'Unmute' : 'Mute'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleCamera}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-white hover:bg-white/15 transition-colors cursor-pointer"
                      title={cameraActive ? 'Turn camera off' : 'Turn camera on'}
                    >
                      {cameraActive ? (
                        <Video className="w-3 h-3" />
                      ) : (
                        <VideoOff className="w-3 h-3 text-[#FCA5A5]" />
                      )}
                      <span>{cameraActive ? 'Cam Off' : 'Cam On'}</span>
                    </button>
                  </div>

                  {recordSessionEnabled && (
                    <button
                      type="button"
                      onClick={handleSaveClip}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
                      title="Download local recording clip"
                    >
                      <Bookmark className="w-3 h-3" />
                      <span>Save Clip</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="px-4 py-3.5 bg-white border-t border-[#E2E8F0]">
            <div className="p-3.5 rounded-md border border-[#E2E8F0] bg-white shadow-xs">
              <span className="type-meta font-medium text-[#2563EB] block mb-1">
                {isFollowUpPhase && currentQ.followUpQuestion ? 'Follow-up' : currentQ.topic}
              </span>
              <p className="text-[14px] leading-relaxed text-[#0F172A]">
                {isFollowUpPhase && currentQ.followUpQuestion
                  ? currentQ.followUpQuestion
                  : currentQ.questionText}
              </p>
            </div>
          </div>

          <div className="px-4 pb-4 bg-white space-y-3">
            {(showTextEditor || studentInput.trim().length > 0) && (
              <Textarea
                rows={3}
                value={studentInput}
                onChange={(e) => setStudentInput(e.target.value)}
                placeholder="Your response..."
              />
            )}

            {loadingFollowUp && (
              <div className="py-2 px-4 mx-auto max-w-xs text-center rounded-md bg-[#F8FAFC] border border-[#E2E8F0] text-xs text-[#334155] flex items-center justify-center gap-2">
                <div className="w-3 h-3 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin" />
                <span>Evaluating...</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant={isListening ? 'danger' : 'secondary'}
                  size="sm"
                  onClick={toggleMic}
                >
                  {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5 text-[#64748B]" />}
                  <span>{isListening ? 'Stop Speech' : 'Speak'}</span>
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowTextEditor((prev) => !prev)}
                >
                  {showTextEditor ? 'Hide text' : 'Type'}
                </Button>
              </div>

              <div className="flex items-center gap-2">
                {(studentInput.trim().length > 0 || isListening) && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={!isFollowUpPhase ? handleSubmitMainAnswer : handleSubmitFollowUpAnswer}
                    disabled={loadingFollowUp}
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{!isFollowUpPhase ? 'Submit' : 'Next'}</span>
                  </Button>
                )}

                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => handleCompleteInterviewFlow(questions)}
                >
                  <PhoneOff className="w-3.5 h-3.5" />
                  <span>End</span>
                </Button>
              </div>
            </div>
          </div>
        </Card>
      </div>
    );
  }

  if (stage === 'report-view' && coachingReport) {
    return (
      <div className="max-w-3xl mx-auto">
        <Card padding="none" className="overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <div>
              <h2 className="type-section-title">Session Review</h2>
              <p className="type-meta tabular-nums mt-0.5">
                {assignedPdf.title} · <span className="font-medium text-[#0F172A]">{coachingReport.overallScore}/100</span>
              </p>
            </div>

            <button
              onClick={() => onNavigate('overview')}
              className="p-1 text-[#64748B] hover:text-[#0F172A] rounded cursor-pointer"
              aria-label="Close review"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3.5">
            {recordedUrl && (
              <div className="border border-[#E2E8F0] rounded-md overflow-hidden bg-white">
                <div className="px-3.5 py-2 border-b border-[#E2E8F0] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Video className="w-3.5 h-3.5 text-[#475569]" />
                    <span className="type-card-title">Session Recording Player</span>
                    {savedClipCount > 0 && (
                      <span className="type-meta tabular-nums">({savedClipCount} clip saved)</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="inline-flex items-center bg-white border border-[#E2E8F0] rounded p-0.5">
                      {([1, 1.25, 1.5] as const).map((rate) => (
                        <button
                          key={rate}
                          type="button"
                          onClick={() => handlePlaybackSpeed(rate)}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer transition-colors ${
                            playbackRate === rate
                              ? 'bg-[#183653] text-white'
                              : 'text-[#475569] hover:text-[#0F172A]'
                          }`}
                        >
                          {rate}x
                        </button>
                      ))}
                    </div>

                    <a
                      href={recordedUrl}
                      download={`codexa-session-${Date.now()}.webm`}
                      className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-[#0F172A] bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] rounded-md transition-colors"
                    >
                      <Download className="w-3.5 h-3.5 text-[#475569]" />
                      <span>Download .webm</span>
                    </a>
                  </div>
                </div>

                <div className="p-3 space-y-2.5">
                  {recordedKind === 'video' ? (
                    <video
                      ref={videoPlayerRef}
                      src={recordedUrl}
                      controls
                      className="w-full max-h-64 rounded-md bg-[#0F172A]"
                    />
                  ) : (
                    <audio
                      ref={audioPlayerRef}
                      src={recordedUrl}
                      controls
                      className="w-full"
                    />
                  )}

                  {questionMarkers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="type-meta mr-1">Jump to question:</span>
                      {questionMarkers.map((marker) => (
                        <button
                          key={marker.questionNumber}
                          type="button"
                          onClick={() => handleSeekToMarker(marker.timeSec)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#2563EB] hover:text-[#1D4ED8] text-xs text-[#334155] tabular-nums cursor-pointer transition-colors"
                        >
                          <span className="font-medium">Q{marker.questionNumber}</span>
                          <span className="font-mono text-[11px] text-[#64748B]">
                            {formatRecTime(marker.timeSec)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                <span className="type-card-title block">Strengths</span>
                <p className="type-body">{coachingReport.strengths[0]}</p>
              </div>

              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-1">
                <span className="type-card-title block">Focus Next</span>
                <p className="type-body">{coachingReport.weaknesses[0]}</p>
              </div>
            </div>

            <div className="space-y-2.5">
              {coachingReport.deliveryMetrics.hasSpeechData && (
                <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedSection(expandedSection === 'habits' ? null : 'habits')}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <div className="flex items-center gap-2">
                      <Activity className="w-3.5 h-3.5 text-[#475569]" />
                      <span className="type-card-title">Speech Delivery Analytics</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="type-meta tabular-nums">
                        {coachingReport.deliveryMetrics.wordsPerMinute} WPM
                      </span>
                      {expandedSection === 'habits' ? (
                        <ChevronUp className="w-4 h-4 text-[#64748B]" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#64748B]" />
                      )}
                    </div>
                  </button>
                  {expandedSection === 'habits' && (
                    <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="p-2.5 bg-white border border-[#E2E8F0] rounded-md">
                        <span className="type-meta block">Spoken Volume</span>
                        <p className="type-body mt-0.5">{coachingReport.deliveryMetrics.fillerWords}</p>
                      </div>
                      <div className="p-2.5 bg-white border border-[#E2E8F0] rounded-md">
                        <span className="type-meta block">Measured Cadence</span>
                        <p className="type-body mt-0.5">{coachingReport.deliveryMetrics.cadence}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="border border-[#E2E8F0] rounded-md overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedSection(expandedSection === 'evaluations' ? null : 'evaluations')}
                  className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#F8FAFC] cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-3.5 h-3.5 text-[#475569]" />
                    <span className="type-card-title">Question Evaluations &amp; Model Answers</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="type-meta font-semibold text-[#0F172A] tabular-nums">
                      {coachingReport.overallScore}/100
                    </span>
                    {expandedSection === 'evaluations' ? (
                      <ChevronUp className="w-4 h-4 text-[#64748B]" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#64748B]" />
                    )}
                  </div>
                </button>
                {expandedSection === 'evaluations' && (
                  <div className="p-3 border-t border-[#E2E8F0] bg-[#F8FAFC] space-y-2.5">
                    {coachingReport.answerCorrections.map((corr) => (
                      <div
                        key={corr.questionNumber}
                        className="p-3 bg-white border border-[#E2E8F0] rounded-md space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="type-card-title">
                            Q{corr.questionNumber}: {corr.questionText}
                          </span>
                          <span className="text-xs font-semibold text-[#0F172A] shrink-0 tabular-nums">
                            {corr.score}/100
                          </span>
                        </div>
                        <p className="type-body text-[#334155]">
                          <strong className="font-medium text-[#0F172A]">Response:</strong>{' '}
                          {corr.studentResponse}
                        </p>
                        <p className="type-meta text-[#475569]">{corr.critique}</p>
                        <div className="p-2 bg-[#F8FAFC] border border-[#E2E8F0] rounded text-xs text-[#334155]">
                          <strong className="font-medium text-[#0F172A]">Model Answer:</strong> {corr.modelAnswer}
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="type-meta">{corr.groundedSourceTip}</span>
                          {track !== 'hr' && (
                            <button
                              type="button"
                              onClick={() => onNavigate('knowledge')}
                              className="text-xs font-medium text-[#2563EB] hover:underline cursor-pointer shrink-0"
                            >
                              Open Knowledge Hub
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                    {coachingReport.improvementTips.length > 0 && (
                      <div className="p-2.5 bg-white border border-[#E2E8F0] rounded-md space-y-0.5">
                        <span className="type-card-title block">Next Practice Drills</span>
                        {coachingReport.improvementTips.map((tip, i) => (
                          <p key={i} className="type-body">
                            • {tip}
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="px-4 py-2.5 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setStage('ready');
                setStudentInput('');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Practice Again</span>
            </Button>

            <Button size="sm" onClick={() => onNavigate('overview')}>
              <Check className="w-3.5 h-3.5" />
              <span>Done</span>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return null;
};
