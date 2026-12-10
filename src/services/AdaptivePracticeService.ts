import { attemptRepository } from '../repositories/AttemptRepository';
import { questionRepository } from '../repositories/QuestionRepository';

type TopicStat = {
  subject: string;
  topic: string;
  questionCount: number;
  attempted: number;
  correct: number;
  accuracy: number | null;
  priority: number;
  reason: string;
  questions: any[];
};

function normalizedKey(subject: string, topic: string): string {
  return `${subject.trim().toLowerCase()}::${topic.trim().toLowerCase()}`;
}

function difficultyFit(difficulty: string, accuracy: number | null): number {
  const level = String(difficulty || 'MEDIUM').toUpperCase();
  if (accuracy === null) return level === 'EASY' ? 1 : level === 'MEDIUM' ? 0.9 : 0.45;
  if (accuracy < 0.5) return level === 'EASY' ? 1 : level === 'MEDIUM' ? 0.9 : 0.35;
  if (accuracy < 0.75) return level === 'MEDIUM' ? 1 : level === 'EASY' ? 0.65 : 0.85;
  return level === 'HARD' ? 1 : level === 'MEDIUM' ? 0.85 : 0.5;
}

/**
 * Deterministic, explainable practice selection.
 *
 * Priority combines:
 * - weakness (55%): topics with low recent accuracy rise to the top
 * - PYQ frequency (25%): historically common topics receive more attention
 * - under-practice (20%): topics with little student exposure get a boost
 *
 * The selection phase uses round-robin topic coverage and a per-topic cap so
 * that a single high-frequency topic does not consume the complete session.
 */
export class AdaptivePracticeService {
  async buildPlan(studentId: string, input: {
    exam?: string;
    subject?: string;
    limit?: number;
  }) {
    const limit = Math.max(5, Math.min(20, Math.floor(Number(input.limit) || 10)));
    const exam = (input.exam || '').trim();
    const subjectFilter = (input.subject || '').trim();

    const candidateFilter: any = { category: 'PYQ' };
    if (exam) candidateFilter.exam = exam;

    const candidatePoolTotal = await questionRepository.count(candidateFilter);
    const candidates: any[] = await questionRepository.list(candidateFilter, 2000, 0);
    const scopedCandidates = subjectFilter
      ? candidates.filter((question) =>
          String((question.subjectId as any)?.name || '').toLowerCase()
            .includes(subjectFilter.toLowerCase())
        )
      : candidates;

    const history = await attemptRepository.getPracticeHistory(studentId, 80);
    const recentQuestionIds = new Set<string>();
    const performance = new Map<string, { attempted: number; correct: number }>();
    const uniqueAttempted = new Set<string>();

    for (const attempt of history as any[]) {
      for (const answer of attempt.answers || []) {
        const question = answer.questionId;
        const questionId = String(question?._id || question || '');
        if (!questionId || questionId === '[object Object]') continue;
        recentQuestionIds.add(questionId);
        uniqueAttempted.add(questionId);

        if (!question || typeof question !== 'object' || !question.subjectId || !question.topicId) continue;
        if (typeof answer.isCorrect !== 'boolean') continue;

        const subjectName = String(question.subjectId.name || 'General');
        const topicName = String(question.topicId.name || 'Unclassified');
        const key = normalizedKey(subjectName, topicName);
        const current = performance.get(key) || { attempted: 0, correct: 0 };
        current.attempted += 1;
        if (answer.isCorrect) current.correct += 1;
        performance.set(key, current);
      }
    }

    const groups = new Map<string, TopicStat>();
    for (const question of scopedCandidates) {
      const subjectName = String((question.subjectId as any)?.name || 'General');
      const topicName = String((question.topicId as any)?.name || 'Unclassified');
      const key = normalizedKey(subjectName, topicName);
      const current = groups.get(key) || {
        subject: subjectName,
        topic: topicName,
        questionCount: 0,
        attempted: 0,
        correct: 0,
        accuracy: null,
        priority: 0,
        reason: '',
        questions: [],
      };
      current.questionCount += 1;
      current.questions.push(question);
      groups.set(key, current);
    }

    const maxFrequency = Math.max(1, ...Array.from(groups.values()).map((group) => group.questionCount));

    for (const [key, group] of groups) {
      const studentStats = performance.get(key) || { attempted: 0, correct: 0 };
      group.attempted = studentStats.attempted;
      group.correct = studentStats.correct;
      group.accuracy = studentStats.attempted > 0
        ? studentStats.correct / studentStats.attempted
        : null;

      const weakness = group.accuracy === null ? 0.55 : 1 - group.accuracy;
      const pyqFrequency = group.questionCount / maxFrequency;
      const underPractice = 1 / (1 + Math.log1p(group.attempted));
      group.priority = Number((
        0.55 * weakness +
        0.25 * pyqFrequency +
        0.20 * underPractice
      ).toFixed(4));

      if (group.accuracy !== null && group.accuracy < 0.5) {
        group.reason = `Your recent accuracy is ${Math.round(group.accuracy * 100)}% in this topic.`;
      } else if (group.attempted === 0) {
        group.reason = 'You have no recorded practice history in this topic yet.';
      } else if (group.questionCount === maxFrequency) {
        group.reason = 'This is one of the most frequent topics in the saved PYQ set.';
      } else {
        group.reason = 'This topic is due for another focused revision session.';
      }
    }

    const rankedTopics = Array.from(groups.values())
      .sort((a, b) => b.priority - a.priority || b.questionCount - a.questionCount);

    const topicQueues = rankedTopics.map((topic) => {
      const unseen = topic.questions.filter((question) =>
        !recentQuestionIds.has(String(question._id))
      );
      const pool = unseen.length ? unseen : [];
      pool.sort((a, b) => {
        const fitA = difficultyFit(a.difficulty, topic.accuracy);
        const fitB = difficultyFit(b.difficulty, topic.accuracy);
        return fitB - fitA || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      });
      return { topic, pool, cursor: 0, selected: 0 };
    }).filter((entry) => entry.pool.length > 0);

    const selected: any[] = [];
    const perTopicCap = topicQueues.length
      ? Math.max(3, Math.ceil(limit / topicQueues.length))
      : 0;
    // Round-robin passes ensure broad topic coverage before selecting a second
    // or third question from the same topic.
    while (selected.length < limit) {
      let addedThisPass = false;
      for (const entry of topicQueues) {
        if (selected.length >= limit) break;
        if (entry.selected >= perTopicCap || entry.cursor >= entry.pool.length) continue;

        const question = entry.pool[entry.cursor++];
        entry.selected += 1;
        addedThisPass = true;

        const verified = question.answerVerified === true;
        selected.push({
          id: String(question._id),
          questionText: String(question.questionText || ''),
          options: Array.isArray(question.options) ? question.options : [],
          type: String(question.type || 'MCQ'),
          difficulty: String(question.difficulty || 'MEDIUM'),
          marks: Number(question.marks || 0),
          subject: entry.topic.subject,
          topic: entry.topic.topic,
          exam: String(question.exam || exam || ''),
          examYear: question.examYear ? Number(question.examYear) : null,
          answerVerified: verified,
          ...(verified ? { correctAnswer: question.correctAnswer, explanation: String(question.explanation || '') } : {}),
          topicPriority: entry.topic.priority,
          recommendationReason: entry.topic.reason,
        });
      }
      if (!addedThisPass) break;
    }

    const topicSummary = rankedTopics.slice(0, 8).map((topic) => ({
      subject: topic.subject,
      topic: topic.topic,
      priority: topic.priority,
      questionCount: topic.questionCount,
      attempted: topic.attempted,
      accuracy: topic.accuracy === null ? null : Math.round(topic.accuracy * 100),
      reason: topic.reason,
    }));

    return {
      exam: exam || 'All exams',
      subject: subjectFilter || 'All subjects',
      requestedQuestions: limit,
      recommendedQuestions: selected.length,
      historyAttemptsAnalyzed: history.length,
      uniqueRecentQuestions: uniqueAttempted.size,
      candidatePoolTotal,
      candidatePoolTruncated: candidatePoolTotal > 2000,
      selectionMethod: 'explainable-topic-priority-round-robin',
      scoringWeights: {
        weakness: 0.55,
        pyqFrequency: 0.25,
        underPractice: 0.20,
      },
      topicPriorities: topicSummary,
      questions: selected,
      note: candidatePoolTotal === 0
        ? 'No PYQs are available for this exam filter. Import previous-year papers first.'
        : selected.length < limit
          ? 'Fewer unseen PYQs were available than requested. Import more papers or broaden the exam filter.'
          : candidatePoolTotal > 2000
            ? 'The candidate pool exceeded the 2,000-question analysis limit. The plan uses the first 2,000 matching records.'
            : 'Questions are selected from saved PYQs and recent attempts are excluded. Answer keys are shown only when marked as verified.',
    };
  }
}

export const adaptivePracticeService = new AdaptivePracticeService();
