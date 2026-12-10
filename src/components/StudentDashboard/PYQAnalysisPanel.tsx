'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useAppSelector } from '../../lib/redux/hooks';
import { BookOpen, ChevronDown, ChevronUp, FileSearch, Loader, RefreshCw } from 'lucide-react';

type PYQQuestion = {
  id: string;
  questionText: string;
  type: string;
  options: string[];
  answerVerified: boolean;
  correctAnswer?: any;
  explanation?: string;
  difficulty: string;
  marks: number;
  exam: string;
  examYear: number | null;
};

type PYQTopic = {
  subject: string;
  topic: string;
  questionCount: number;
  totalMarks: number;
  questionSharePct: number;
  marksSharePct: number;
  years: number[];
  yearCounts: Array<{ year: number; count: number }>;
  questions: PYQQuestion[];
};

type PYQAnalysis = {
  exam: string;
  fromYear?: number;
  toYear?: number;
  totalQuestions: number;
  topicCount: number;
  partial: boolean;
  topics: PYQTopic[];
};

export default function PYQAnalysisPanel() {
  const token = useAppSelector(state => state.auth.accessToken);
  const currentYear = new Date().getFullYear();
  const [exam, setExam] = useState('GATE CSE');
  const [fromYear, setFromYear] = useState(String(currentYear - 9));
  const [toYear, setToYear] = useState(String(currentYear));
  const [analysis, setAnalysis] = useState<PYQAnalysis | null>(null);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadAnalysis = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!token) return;

    const from = Number(fromYear);
    const to = Number(toYear);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1950 || to > 2100 || from > to) {
      setError('Enter a valid year range.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        exam: exam.trim(),
        fromYear: String(from),
        toYear: String(to),
      });
      const response = await fetch(`/api/ai/pyq-analysis?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not load PYQ analysis.');
      setAnalysis(payload.data || null);
      setSelectedTopic(null);
    } catch (err: any) {
      setAnalysis(null);
      setError(err.message || 'Could not load PYQ analysis.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) void loadAnalysis();
    // Fetch once after the authenticated dashboard is mounted.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const maxTopicCount = useMemo(
    () => Math.max(1, ...(analysis?.topics || []).map(topic => topic.questionCount)),
    [analysis]
  );

  const selected = analysis?.topics.find(topic => topic.subject + '::' + topic.topic === selectedTopic);

  const verifiedAnswerLabel = (question: PYQQuestion) => {
    if (!question.answerVerified) return 'Answer key not verified';
    const value = question.correctAnswer;
    if (typeof value === 'number') return `Correct option: ${String.fromCharCode(65 + value)}`;
    if (Array.isArray(value)) return `Verified answer: ${value.join(', ')}`;
    return `Verified answer: ${String(value)}`;
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-blue-600" />
            Previous Year Question Analysis
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            Explore questions saved from previous papers, grouped by syllabus topic.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAnalysis()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold disabled:opacity-50"
        >
          {loading ? <Loader className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
          Refresh analysis
        </button>
      </div>

      <form onSubmit={loadAnalysis} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Exam</label>
          <input
            value={exam}
            onChange={event => setExam(event.target.value)}
            placeholder="GATE CSE"
            maxLength={100}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">From year</label>
          <input
            type="number"
            min="1950"
            max="2100"
            value={fromYear}
            onChange={event => setFromYear(event.target.value)}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">To year</label>
          <input
            type="number"
            min="1950"
            max="2100"
            value={toYear}
            onChange={event => setToYear(event.target.value)}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-blue-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !exam.trim()}
          className="sm:col-span-4 w-full sm:w-auto sm:justify-self-end px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50"
        >
          {loading ? 'Analyzing...' : 'Analyze saved papers'}
        </button>
      </form>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {analysis && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{analysis.totalQuestions}</p>
              <p className="text-xs text-slate-500 mt-1">PYQs in this range</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{analysis.topicCount}</p>
              <p className="text-xs text-slate-500 mt-1">Topics identified</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 col-span-2 sm:col-span-1">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{analysis.topics.reduce((sum, topic) => sum + topic.years.length, 0)}</p>
              <p className="text-xs text-slate-500 mt-1">Topic-year appearances</p>
            </div>
          </div>

          {analysis.partial && (
            <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
              The report reached the display limit. The totals include all matching records, but only the first 5,000 are shown for topic exploration.
            </p>
          )}

          {analysis.totalQuestions === 0 ? (
            <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center">
              <BookOpen className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <h3 className="font-semibold text-slate-700">No papers found for this selection</h3>
              <p className="text-sm text-slate-500 mt-1">Ask a teacher to upload the exam papers with their correct year in the PDF import section.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-3 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold text-slate-800">Topics by question frequency</h3>
                  <span className="text-xs text-slate-500">{analysis.exam} · {fromYear}–{toYear}</span>
                </div>
                {analysis.topics.map(topic => {
                  const key = topic.subject + '::' + topic.topic;
                  const active = selectedTopic === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedTopic(active ? null : key)}
                      className={`w-full text-left rounded-xl border p-3 transition ${active ? 'border-blue-400 bg-blue-50/50' : 'border-slate-200 hover:border-slate-300'}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[11px] text-slate-500">{topic.subject}</p>
                          <p className="text-sm font-semibold text-slate-800 truncate">{topic.topic}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right shrink-0">
                            <span className="block text-sm font-bold text-slate-800 tabular-nums">{topic.questionCount} PYQs</span>
                            <span className="block text-[10px] text-slate-500">{topic.questionSharePct}% of questions</span>
                          </div>
                          {active ? <ChevronUp className="w-4 h-4 text-slate-500" /> : <ChevronDown className="w-4 h-4 text-slate-500" />}
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-blue-500 rounded-full" style={{ width: `${(topic.questionCount / maxTopicCount) * 100}%` }} />
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {topic.yearCounts.map(item => (
                          <span key={item.year} className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                            {item.year}: {item.count}
                          </span>
                        ))}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-2">
                {selected ? (
                  <div className="border border-slate-200 rounded-xl p-4">
                    <div className="mb-3">
                      <p className="text-xs text-slate-500">{selected.subject}</p>
                      <h3 className="font-bold text-slate-800">{selected.topic}</h3>
                      <p className="text-xs text-slate-500 mt-1">{selected.questionCount} saved questions · {selected.totalMarks} total marks</p>
                      <p className="text-[11px] text-slate-500 mt-1">Marks share: {selected.marksSharePct}% of the selected PYQ set</p>
                    </div>
                    <div className="flex flex-col gap-3 max-h-[620px] overflow-y-auto pr-1">
                      {selected.questions.map((question, index) => (
                        <article key={question.id} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className="text-[10px] font-semibold text-blue-700">{question.exam} {question.examYear || 'Year not recorded'}</span>
                            <span className="text-[10px] text-slate-500">{question.marks} mark(s)</span>
                          </div>
                          <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">{index + 1}. {question.questionText}</p>
                          {question.options?.length > 0 && (
                            <ul className="mt-2 space-y-1">
                              {question.options.map((option, optionIndex) => (
                                <li key={optionIndex} className="text-[11px] text-slate-600">
                                  {String.fromCharCode(65 + optionIndex)}. {option}
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className={`mt-2 text-[10px] font-medium ${question.answerVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                            {verifiedAnswerLabel(question)}
                          </p>
                          {question.answerVerified && question.explanation && (
                            <p className="mt-2 text-[11px] text-slate-600 border-t border-slate-200 pt-2">{question.explanation}</p>
                          )}
                        </article>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="h-full min-h-52 rounded-xl border border-dashed border-slate-300 flex items-center justify-center p-6 text-center">
                    <div>
                      <BookOpen className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-700">Select a topic</p>
                      <p className="text-xs text-slate-500 mt-1">View its saved PYQs, source years and verified explanations.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
