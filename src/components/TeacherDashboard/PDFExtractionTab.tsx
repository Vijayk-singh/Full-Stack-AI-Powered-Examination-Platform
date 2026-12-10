'use client';

import React, { useState } from 'react';
import { useAppSelector, useAppDispatch } from '../../lib/redux/hooks';
import { useQueryClient } from '@tanstack/react-query';
import { showToast } from '../../lib/redux/slices/toastSlice';
import { FileText, Loader, Save, UploadCloud } from 'lucide-react';

export default function PDFExtractionTab() {
  const token = useAppSelector(state => state.auth.accessToken);
  const dispatch = useAppDispatch();
  const queryClient = useQueryClient();

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [exam, setExam] = useState('GATE CSE');
  const [examYear, setExamYear] = useState(String(new Date().getFullYear()));
  const [pdfLoading, setPdfLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pdfResultQuestions, setPdfResultQuestions] = useState<any[]>([]);
  const [metadata, setMetadata] = useState<any | null>(null);

  const handlePdfUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pdfFile) return;

    const year = Number(examYear);
    if (!exam.trim() || !Number.isInteger(year) || year < 1950 || year > 2100) {
      dispatch(showToast('Enter a valid exam name and paper year.', 'error'));
      return;
    }

    setPdfLoading(true);
    setPdfResultQuestions([]);
    setMetadata(null);

    const formData = new FormData();
    formData.append('file', pdfFile);

    try {
      const res = await fetch('/api/ai/analyze-pdf', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.message || 'PDF processing failed');

      const questions = Array.isArray(data.data?.questions) ? data.data.questions : [];
      setPdfResultQuestions(questions);
      setMetadata(data.data?.metadata || null);

      if (questions.length === 0) {
        dispatch(showToast(data.data?.metadata?.note || 'No questions were extracted. Check whether the PDF contains selectable text or OCR output.', 'error'));
      } else {
        dispatch(showToast(`Extracted ${questions.length} questions. Review topic labels before saving.`, 'success'));
      }
    } catch (err: any) {
      dispatch(showToast(err.message || 'Error processing PDF', 'error'));
    } finally {
      setPdfLoading(false);
    }
  };

  const savePdfExtracted = async () => {
    if (!exam.trim() || !examYear || pdfResultQuestions.length === 0) return;
    setSaving(true);

    let saved = 0;
    const failures: string[] = [];

    try {
      for (const q of pdfResultQuestions) {
        const payload = {
          ...q,
          subjectName: q.subject || 'General',
          topicName: q.topic || 'Unclassified',
          exam: exam.trim(),
          examYear: Number(examYear),
          category: 'PYQ',
          answerKeyFound: q.answerKeyFound === true,
          answerVerified: q.answerKeyFound === true && q.answerVerified === true,
          correctAnswer: q.answerKeyFound === true ? q.correctAnswer : '',
          explanation: q.answerKeyFound === true ? (q.explanation || '') : '',
          options: Array.isArray(q.options) ? q.options : [],
          marks: Number(q.marks || 1),
          negativeMarks: Number(q.negativeMarks || 0),
        };

        const response = await fetch('/api/questions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        });
        const result = await response.json();

        if (response.ok) saved += 1;
        else failures.push(result.message || q.questionText?.slice(0, 80) || 'Unknown question');
      }

      queryClient.invalidateQueries({ queryKey: ['allQuestions'] });
      queryClient.invalidateQueries({ queryKey: ['pyq-analysis'] });

      if (failures.length === 0) {
        dispatch(showToast(`Saved ${saved} PYQs for ${exam} ${examYear}.`, 'success'));
        setPdfResultQuestions([]);
      } else {
        dispatch(showToast(`Saved ${saved}; ${failures.length} questions need review. Check the question bank for errors.`, 'error'));
      }
    } catch (err: any) {
      dispatch(showToast(err.message || 'Failed to save extracted questions.', 'error'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="bg-white shadow-sm border border-slate-200 p-6 rounded-2xl">
        <h2 className="text-xl font-bold mb-2 flex items-center gap-2 text-blue-600">
          <FileText className="w-5 h-5" />
          Previous Year Paper Import
        </h2>
        <p className="text-sm text-slate-500 mb-6">
          Upload one paper at a time. Solvekar extracts the questions and topic labels; you review them before they enter the shared PYQ bank.
        </p>

        <form onSubmit={handlePdfUpload} className="flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Exam</label>
              <input
                type="text"
                required
                maxLength={100}
                value={exam}
                onChange={(e) => setExam(e.target.value)}
                placeholder="e.g. GATE CSE"
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Paper year</label>
              <input
                type="number"
                required
                min="1950"
                max="2100"
                value={examYear}
                onChange={(e) => setExamYear(e.target.value)}
                className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-800 text-sm outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-500 mb-1.5">Question paper PDF</label>
            <input
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => setPdfFile(e.target.files?.[0] || null)}
              className="w-full px-4 py-3 bg-white border border-slate-200 rounded-xl text-slate-800 text-xs outline-none cursor-pointer"
            />
            {pdfFile && <p className="text-xs text-slate-500 mt-2">{pdfFile.name} · {(pdfFile.size / 1024 / 1024).toFixed(2)} MB</p>}
          </div>

          <button
            type="submit"
            disabled={pdfLoading || !pdfFile || !exam.trim() || !examYear}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition disabled:opacity-50"
          >
            {pdfLoading ? <Loader className="w-5 h-5 animate-spin" /> : <UploadCloud className="w-5 h-5" />}
            {pdfLoading ? 'Extracting questions...' : 'Extract questions from paper'}
          </button>
        </form>
      </div>

      {metadata && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600">
          <strong>{metadata.title || 'PDF processing result'}</strong>
          <span className="ml-2">{metadata.numPages || 0} pages</span>
          {metadata.note && <p className="mt-1">{metadata.note}</p>}
        </div>
      )}

      {pdfResultQuestions.length > 0 && (
        <div className="bg-white shadow-sm border border-blue-100 p-6 rounded-2xl">
          <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 mb-6">
            <div>
              <h3 className="text-lg font-bold text-blue-600">Review extracted PYQs</h3>
              <p className="text-xs text-slate-500 mt-1">{pdfResultQuestions.length} questions · {exam} {examYear}</p>
            </div>
            <button
              onClick={savePdfExtracted}
              disabled={saving}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer transition disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {saving ? <Loader className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? 'Saving...' : 'Save reviewed questions'}
            </button>
          </div>

          <div className="flex flex-col gap-4">
            {pdfResultQuestions.map((q, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-slate-200">
                <h4 className="font-semibold text-slate-800 text-sm">{idx + 1}. {q.questionText}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 my-3">
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Subject · review if needed</label>
                    <input
                      value={q.subject || 'General'}
                      onChange={(event) => setPdfResultQuestions(current => current.map((item, itemIndex) => itemIndex === idx ? { ...item, subject: event.target.value } : item))}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs text-slate-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold uppercase text-slate-500 mb-1">Topic · standardize across years</label>
                    <input
                      value={q.topic || 'Unclassified'}
                      onChange={(event) => setPdfResultQuestions(current => current.map((item, itemIndex) => itemIndex === idx ? { ...item, topic: event.target.value } : item))}
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs text-slate-700"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 mb-3">
                  <span className="px-2 py-1 bg-slate-100 text-[10px] rounded text-slate-600 font-semibold">{q.difficulty || 'MEDIUM'}</span>
                  <span className={`px-2 py-1 text-[10px] rounded font-semibold ${q.answerVerified ? 'bg-emerald-50 text-emerald-700' : q.answerKeyFound ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                    {q.answerVerified ? 'Answer key verified by reviewer' : q.answerKeyFound ? 'Answer key detected · review needed' : 'No answer key detected'}
                  </span>
                </div>
                {q.answerKeyFound && (
                  <div className="mt-2 p-3 rounded-lg border border-amber-100 bg-amber-50/60">
                    <p className="text-xs text-amber-900">
                      Extracted answer: <strong>{Array.isArray(q.correctAnswer) ? q.correctAnswer.join(', ') : String(q.correctAnswer)}</strong>
                    </p>
                    <label className="flex items-start gap-2 mt-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={q.answerVerified === true}
                        onChange={(event) => setPdfResultQuestions(current => current.map((item, itemIndex) =>
                          itemIndex === idx ? { ...item, answerVerified: event.target.checked } : item
                        ))}
                        className="mt-0.5"
                      />
                      I checked this answer against the supplied answer key and confirm it is correct.
                    </label>
                  </div>
                )}
                {Array.isArray(q.options) && q.options.length > 0 && (
                  <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {q.options.map((opt: string, oi: number) => (
                      <li key={oi} className={`p-2 rounded border ${q.answerVerified === true && Number(q.correctAnswer) === oi ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-slate-50 border-slate-200 text-slate-700'}`}>
                        {String.fromCharCode(65 + oi)}. {opt}
                      </li>
                    ))}
                  </ul>
                )}
                {q.answerKeyFound && q.explanation && (
                  <p className="mt-3 text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg">
                    <strong>Extracted explanation (not yet verified):</strong> {q.explanation}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
