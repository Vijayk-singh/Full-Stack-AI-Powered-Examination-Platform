import { AdaptivePracticeService } from './AdaptivePracticeService';
import { attemptRepository } from '../repositories/AttemptRepository';
import { questionRepository } from '../repositories/QuestionRepository';

jest.mock('../repositories/AttemptRepository', () => ({
  attemptRepository: {
    getPracticeHistory: jest.fn(),
  },
}));

jest.mock('../repositories/QuestionRepository', () => ({
  questionRepository: {
    list: jest.fn(),
    count: jest.fn(),
  },
}));

const attemptsMock = attemptRepository as jest.Mocked<typeof attemptRepository>;
const questionsMock = questionRepository as jest.Mocked<typeof questionRepository>;

function question(id: string, topic: string, difficulty = 'MEDIUM', verified = false) {
  return {
    _id: id,
    questionText: `Question about ${topic} - ${id}`,
    subjectId: { name: 'Computer Science' },
    topicId: { name: topic },
    options: ['A', 'B', 'C', 'D'],
    type: 'MCQ',
    difficulty,
    marks: 2,
    exam: 'GATE CSE',
    examYear: 2024,
    category: 'PYQ',
    answerVerified: verified,
    correctAnswer: verified ? 1 : '',
    explanation: verified ? 'Verified explanation' : '',
    createdAt: new Date('2024-01-01'),
  };
}

function historyQuestion(id: string, topic: string) {
  return {
    _id: id,
    subjectId: { name: 'Computer Science' },
    topicId: { name: topic },
  };
}

describe('AdaptivePracticeService', () => {
  const service = new AdaptivePracticeService();

  beforeEach(() => {
    jest.clearAllMocks();
    questionsMock.count.mockResolvedValue(0);
    attemptsMock.getPracticeHistory.mockResolvedValue([] as any);
  });

  it('prioritizes topics where the student has low recent accuracy', async () => {
    const candidates = [
      question('db-1', 'DBMS'),
      question('db-2', 'DBMS'),
      question('os-1', 'Operating Systems'),
      question('os-2', 'Operating Systems'),
    ];
    questionsMock.list.mockResolvedValue(candidates as any);
    questionsMock.count.mockResolvedValue(candidates.length);
    attemptsMock.getPracticeHistory.mockResolvedValue([
      {
        answers: [
          { questionId: historyQuestion('old-db', 'DBMS'), isCorrect: false },
          { questionId: historyQuestion('old-os', 'Operating Systems'), isCorrect: true },
        ],
      },
    ] as any);

    const plan = await service.buildPlan('student-1', { exam: 'GATE CSE', limit: 5 });

    expect(plan.topicPriorities[0].topic).toBe('DBMS');
    expect(plan.topicPriorities[0].accuracy).toBe(0);
    expect(plan.topicPriorities[1].accuracy).toBe(100);
  });

  it('does not recommend questions that appear in recent attempt history', async () => {
    const candidates = [question('q-1', 'DBMS'), question('q-2', 'DBMS')];
    questionsMock.list.mockResolvedValue(candidates as any);
    questionsMock.count.mockResolvedValue(candidates.length);
    attemptsMock.getPracticeHistory.mockResolvedValue([
      { answers: [{ questionId: historyQuestion('q-1', 'DBMS'), isCorrect: false }] },
    ] as any);

    const plan = await service.buildPlan('student-1', { exam: 'GATE CSE', limit: 5 });

    expect(plan.questions.map((item) => item.id)).not.toContain('q-1');
    expect(plan.questions.map((item) => item.id)).toContain('q-2');
  });

  it('uses round-robin selection to cover different topics before repeating one', async () => {
    const topics = ['DBMS', 'Operating Systems', 'Networks', 'Algorithms'];
    const candidates = topics.flatMap((topic) =>
      [1, 2, 3].map((number) => question(`${topic}-${number}`, topic))
    );
    questionsMock.list.mockResolvedValue(candidates as any);
    questionsMock.count.mockResolvedValue(candidates.length);

    const plan = await service.buildPlan('student-1', { exam: 'GATE CSE', limit: 8 });
    const firstFourTopics = plan.questions.slice(0, 4).map((item) => item.topic);

    expect(new Set(firstFourTopics).size).toBe(4);
    expect(plan.recommendedQuestions).toBe(8);
  });

  it('only returns answer keys when the record is marked verified', async () => {
    const candidates = [
      question('verified', 'DBMS', 'MEDIUM', true),
      question('unverified', 'Networks', 'EASY', false),
    ];
    questionsMock.list.mockResolvedValue(candidates as any);
    questionsMock.count.mockResolvedValue(candidates.length);

    const plan = await service.buildPlan('student-1', { exam: 'GATE CSE', limit: 5 });
    const verified = plan.questions.find((item) => item.id === 'verified');
    const unverified = plan.questions.find((item) => item.id === 'unverified');

    expect(verified?.answerVerified).toBe(true);
    expect(unverified?.answerVerified).toBe(false);
    expect(verified).not.toHaveProperty('correctAnswer');
    expect(unverified).not.toHaveProperty('correctAnswer');
  });

  it('reports an empty plan when no PYQs exist', async () => {
    questionsMock.list.mockResolvedValue([] as any);
    questionsMock.count.mockResolvedValue(0);

    const plan = await service.buildPlan('student-1', { exam: 'GATE CSE', limit: 10 });

    expect(plan.recommendedQuestions).toBe(0);
    expect(plan.note).toContain('No PYQs are available');
  });
});
