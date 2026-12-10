'use client';

import React, { useState } from 'react';
import { useAppSelector } from '../../lib/redux/hooks';
import { BrainCircuit, ChevronDown, ChevronUp, Loader, RefreshCw, Target } from 'lucide-react';

type RecommendedQuestion = {
  id: string;
  questionText: string;
  options: string[];
  type: string;
  difficulty: string;
  marks: number;
  subject: string;
  topic: string;
  exam: string;
  examYear: number | null;
  answerVerified: boolean;
  correctAnswer?: any;
  explanation?: string;
  topicPriority: number;
  recommendationReason: string;
};

type PracticePlan = {
  exam: string;
  subject: string;
  requestedQuestions: number;
  recommendedQuestions: number;
  historyAttemptsAnalyzed: number;
  uniqueRecentQuestions: number;
  selectionMethod: string;
  scoringWeights: { weakness: number; pyqFrequency: number; underPractice: number };
  topicPriorities: Array<{
    subject: string;
    topic: string;
    priority: number;
    questionCount: number;
    attempted: number;
    accuracy: number | null;
    reason: string;
  }>;
  questions: RecommendedQuestion[];
  note: string;
};

function answerLabel(value: any): string {
  if (typeof value === 'number' && Number.isInteger(value)) {
    return `Option ${String.fromCharCode(65 + value)}`;
  }
  if (Array.isArray(value)) {
    return value.map((item) => typeof item === 'number' ? String.fromCharCode(65 + item) : String(item)).join(', ');
  }
  return String(value);
}

export default function AdaptivePracticePanel() {
  const token = useAppSelector(state => state.auth.accessToken);
  const [exam, setExam] = useState('GATE CSE');
  const [subject, setSubject] = useState('');
  const [limit, setLimit] = useState('10');
  const [plan, setPlan] = useState<PracticePlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [solutions, setSolutions] = useState<Record<string, { correctAnswer: any; explanation: string }>>({});
  const [solutionLoading, setSolutionLoading] = useState<Record<string, boolean>>({});

  const generatePlan = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!token) return;

    setLoading(true);
    setError('');
    setPlan(null);
    setExpanded(null);
    setSolutions({});
    setSolutionLoading({});

    try {
      const params = new URLSearchParams({
        exam: exam.trim(),
        subject: subject.trim(),
        limit,
      });
      const response = await fetch(`/api/ai/adaptive-practice?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || 'Could not build your practice plan.');
      setPlan(payload.data || null);
    } catch (err: any) {
      setError(err.message || 'Could not build your practice plan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-5 sm:p-6 flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <BrainCircuit className="w-5 h-5 text-indigo-600" />
            Adaptive Practice Planner
          </h2>
          <p className="text-sm text-slate-500 mt-1">
            A practice set selected from your performance history and the saved PYQ bank.
          </p>
        </div>
        {plan && (
          <button
            type="button"
            onClick={() => void generatePlan()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" /> Recalculate
          </button>
        )}
      </div>

      <form onSubmit={generatePlan} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Exam</label>
          <input
            value={exam}
            onChange={event => setExam(event.target.value)}
            placeholder="GATE CSE"
            maxLength={100}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Subject (optional)</label>
          <input
            value={subject}
            onChange={event => setSubject(event.target.value)}
            placeholder="Computer Science"
            maxLength={120}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1.5">Question count</label>
          <select
            value={limit}
            onChange={event => setLimit(event.target.value)}
            className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-indigo-500"
          >
            {[5, 10, 15, 20].map(value => <option key={value} value={value}>{value} questions</option>)}
          </select>
        </div>
        <button
          type="submit"
          disabled={loading || !exam.trim()}
          className="sm:col-span-4 w-full sm:w-auto sm:justify-self-end px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold rounded-lg disabled:opacity-50 inline-flex items-center justify-center gap-2"
        >
          {loading ? <Loader className="w-4 h-4 animate-spin" /> : <Target className="w-4 h-4" />}
          {loading ? 'Building practice plan...' : 'Build my practice plan'}
        </button>
      </form>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      {plan && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{plan.recommendedQuestions}</p>
              <p className="text-[11px] text-slate-500 mt-1">Questions selected</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{plan.topicPriorities.length}</p>
              <p className="text-[11px] text-slate-500 mt-1">Priority topics</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{plan.historyAttemptsAnalyzed}</p>
              <p className="text-[11px] text-slate-500 mt-1">Tests analyzed</p>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <p className="text-2xl font-bold text-slate-800 tabular-nums">{plan.uniqueRecentQuestions}</p>
              <p className="text-[11px] text-slate-500 mt-1">Recent questions seen</p>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <h3 className="font-semibold text-slate-800 mb-3">Why these topics were prioritized</h3>
            {plan.topicPriorities.length === 0 ? (
              <p className="text-sm text-slate-500">No PYQ topics were found for this exam. Import some previous-year papers first.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {plan.topicPriorities.map(topic => (
                  <div key={topic.subject + '::' + topic.topic}>
                    <div className="flex justify-between gap-3 text-xs mb-1">
                      <span className="font-semibold text-slate-700">{topic.topic}</span>
                      <span className="text-slate-500 tabular-nums">Priority {Math.round(topic.priority * 100)}%</span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${Math.min(100, topic.priority * 100)}%` }} />
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1">
                      {topic.accuracy === null ? 'No previous performance data' : `Recent accuracy: ${topic.accuracy}%`}
                      {' · '}{topic.questionCount} saved PYQs
                      {' · '}{topic.reason}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="font-semibold text-slate-800">Recommended questions</h3>
              <span className="text-xs text-slate-500">{plan.exam}</span>
            </div>
            {plan.questions.length === 0 ? (
              <p className="text-sm text-slate-500">{plan.note}</p>
            ) : (
              <div className="flex flex-col gap-3">
                {plan.questions.map((question, index) => {
                  const isExpanded = expanded === question.id;
                  return (
                    <article key={question.id} className="border border-slate-200 rounded-xl p-3">
                      <button
                        type="button"
                        onClick={() => setExpanded(isExpanded ? null : question.id)}
                        className="w-full flex items-start justify-between gap-3 text-left"
                      >
                        <div className="min-w-0">
                          <p className="text-[10px] text-indigo-700 font-semibold">{question.subject} · {question.topic}</p>
                          <p className="text-sm text-slate-800 font-medium mt-1">{index + 1}. {question.questionText}</p>
                          <p className="text-[10px] text-slate-500 mt-2">{question.exam} {question.examYear || ''} · {question.difficulty} · {question.marks} mark(s)</p>
                        </div>
                        {isExpanded ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
                      </button>

                      {isExpanded && (
                        <div className="mt-3 border-t border-slate-100 pt-3">
                          {question.options.length > 0 && (
                            <ul className="space-y-1.5">
                              {question.options.map((option, optionIndex) => (
                                <li key={optionIndex} className="text-xs text-slate-700">
                                  {String.fromCharCode(65 + optionIndex)}. {option}
                                </li>
                              ))}
                            </ul>
                          )}
                          <p className="text-[11px] text-indigo-700 mt-3">{question.recommendationReason}</p>
                          {question.answerVerified ? (
                            <div className="mt-3">
                              <button
                                type="button"
                                disabled={Boolean(solutionLoading[question.id])}
                                onClick={async () => {
                                  if (solutions[question.id]) {
                                    setSolutions(current => {
                                      const next = { ...current };
                                      delete next[question.id];
                                      return next;
                                    });
                                    return;
                                  }

                                  setSolutionLoading(current => ({ ...current, [question.id]: true }));
                                  try {
                                    const response = await fetch(
                                      `/api/ai/adaptive-practice/solution?questionId=${encodeURIComponent(question.id)}`,
                                      { headers: { Authorization: `Bearer ${token}` } }
                                    );
                                    const payload = await response.json();
                                    if (!response.ok) throw new Error(payload.message || 'Could not load the verified answer.');
                                    setSolutions(current => ({ ...current, [question.id]: payload.data }));
                                  } catch (err: any) {
                                    setError(err.message || 'Could not load the verified answer.');
                                  } finally {
                                    setSolutionLoading(current => ({ ...current, [question.id]: false }));
                                  }
                                }}
                                className="text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-50"
                              >
                                {solutionLoading[question.id] ? 'Loading answer...' : solutions[question.id] ? 'Hide verified solution' : 'Reveal verified answer'}
                              </button>
                              {solutions[question.id] && (
                                <div className="mt-2 p-3 rounded-lg bg-emerald-50 border border-emerald-100">
                                  <p className="text-xs font-semibold text-emerald-800">{answerLabel(solutions[question.id].correctAnswer)}</p>
                                  {solutions[question.id].explanation && <p className="text-xs text-emerald-900 mt-1 whitespace-pre-wrap">{solutions[question.id].explanation}</p>}
                                </div>
                              )}
                            </div>
                          ) : (
                            <p className="text-[11px] text-amber-700 mt-3">This question's answer key has not been verified yet, so Solvekar will not reveal or grade it automatically.</p>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-[11px] text-slate-500">{plan.note}</p>
          <p className="text-[10px] text-slate-400">
            Selection weights: weakness 55%, PYQ frequency 25%, under-practice 20%. These are transparent product heuristics, not learned model parameters.
          </p>
        </>
      )}
    </section>
  );
}
