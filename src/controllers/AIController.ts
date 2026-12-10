import { aiService } from '../services/AIService';
import { adaptivePracticeService } from '../services/AdaptivePracticeService';
import { verifyAuth } from '../utils/auth';
import { successResponse, handleRouteError, errorResponse } from '../utils/response';

// Simple in-memory rate limiting to prevent API exhaustion (Denial of Wallet)
const rateLimitCache = new Map<string, { count: number, resetTime: number }>();

function checkRateLimit(userId: string, limit: number, windowMs: number) {
  const now = Date.now();
  const userCache = rateLimitCache.get(userId);
  if (!userCache || now > userCache.resetTime) {
    rateLimitCache.set(userId, { count: 1, resetTime: now + windowMs });
    return true;
  }
  if (userCache.count >= limit) {
    return false;
  }
  userCache.count++;
  return true;
}

export class AIController {
  async generateTest(req: Request) {
    try {
      const user = verifyAuth(req, ['TEACHER', 'ADMIN']);
      if (!checkRateLimit(user.userId, 10, 60 * 60 * 1000)) { // 10 per hour
        return errorResponse('Too many AI requests. Please try again later.', 429);
      }
      const body = await req.json();

      const { subject, topic, difficulty, count } = body;
      if (!subject || !topic) {
        return errorResponse('Subject and Topic are required', 400);
      }

      const questionCount = parseInt(count || '5');
      const difficultyLevel = difficulty || 'MEDIUM';

      const questions = await aiService.generateTestQuestions(
        subject,
        topic,
        difficultyLevel,
        questionCount
      );

      return successResponse(questions, 'AI questions generated successfully');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async analyzePdf(req: Request) {
    try {
      const user = verifyAuth(req, ['TEACHER', 'ADMIN']);
      if (!checkRateLimit(user.userId, 5, 60 * 60 * 1000)) { // 5 PDFs per hour
        return errorResponse('Too many PDF analysis requests. Please try again later.', 429);
      }
      
      const formData = await req.formData();
      const file = formData.get('file') as File;

      if (!file) {
        return errorResponse('No PDF file uploaded', 400);
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const result = await aiService.parsePdfAndExtractQuestions(buffer);
      return successResponse(result, 'PDF parsed and questions extracted successfully');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async analyzePYQ(req: Request) {
    try {
      const user = verifyAuth(req, ['TEACHER', 'ADMIN']);
      if (!checkRateLimit(user.userId, 5, 60 * 60 * 1000)) { // 5 PYQs per hour
        return errorResponse('Too many PYQ analysis requests. Please try again later.', 429);
      }

      const formData = await req.formData();
      const file = formData.get('file') as File;

      if (!file) {
        return errorResponse('No PDF file uploaded', 400);
      }

      const bytes = await file.arrayBuffer();
      const buffer = Buffer.from(bytes);

      const analysis = await aiService.analyzePYQWeightage(buffer);
      return successResponse(analysis, 'PYQ weightage analysis completed successfully');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async getAdaptivePracticeSolution(req: Request) {
    try {
      verifyAuth(req, ['STUDENT']);
      const { searchParams } = new URL(req.url);
      const questionId = (searchParams.get('questionId') || '').trim();

      if (!/^[a-f0-9]{24}$/i.test(questionId)) {
        return errorResponse('A valid question ID is required.', 400);
      }

      const { questionRepository } = await import('../repositories/QuestionRepository');
      const question = await questionRepository.findById(questionId);
      if (!question || question.category !== 'PYQ') {
        return errorResponse('PYQ not found.', 404);
      }
      if (question.answerVerified !== true) {
        return errorResponse('The answer key for this question has not been verified yet.', 409);
      }

      return successResponse({
        questionId: String(question._id),
        correctAnswer: question.correctAnswer,
        explanation: question.explanation || '',
      }, 'Verified answer loaded');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async getAdaptivePractice(req: Request) {
    try {
      const user = verifyAuth(req, ['STUDENT']);
      if (!checkRateLimit(user.userId, 20, 60 * 60 * 1000)) {
        return errorResponse('Too many practice-plan requests. Please try again later.', 429);
      }

      const { searchParams } = new URL(req.url);
      const exam = (searchParams.get('exam') || '').trim();
      const subject = (searchParams.get('subject') || '').trim();
      const limit = Number(searchParams.get('limit') || 10);

      if (exam.length > 100 || subject.length > 120) {
        return errorResponse('Exam or subject filter is too long.', 400);
      }
      if (!Number.isInteger(limit) || limit < 5 || limit > 20) {
        return errorResponse('Question limit must be an integer from 5 to 20.', 400);
      }

      const plan = await adaptivePracticeService.buildPlan(user.userId, {
        exam,
        subject,
        limit,
      });
      return successResponse(plan, 'Personalized practice plan generated');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async getPYQAnalysis(req: Request) {
    try {
      const user = verifyAuth(req);
      if (!checkRateLimit(user.userId, 30, 60 * 60 * 1000)) {
        return errorResponse('Too many PYQ analysis requests. Please try again later.', 429);
      }

      const { searchParams } = new URL(req.url);
      const exam = (searchParams.get('exam') || '').trim();
      const fromYearRaw = searchParams.get('fromYear');
      const toYearRaw = searchParams.get('toYear');
      const fromYear = fromYearRaw ? Number(fromYearRaw) : undefined;
      const toYear = toYearRaw ? Number(toYearRaw) : undefined;

      if (exam.length > 100) {
        return errorResponse('Exam name must be 100 characters or fewer.', 400);
      }
      if (fromYear !== undefined && (!Number.isInteger(fromYear) || fromYear < 1950 || fromYear > 2100)) {
        return errorResponse('fromYear must be a valid year.', 400);
      }
      if (toYear !== undefined && (!Number.isInteger(toYear) || toYear < 1950 || toYear > 2100)) {
        return errorResponse('toYear must be a valid year.', 400);
      }
      if (fromYear !== undefined && toYear !== undefined && fromYear > toYear) {
        return errorResponse('fromYear cannot be later than toYear.', 400);
      }

      const analysis = await aiService.getStoredPYQAnalysis({ exam, fromYear, toYear });
      return successResponse(analysis, 'PYQ topic analysis loaded from saved question records');
    } catch (error) {
      return handleRouteError(error);
    }
  }

  async generateReport(req: Request) {
    try {
      const user = verifyAuth(req);
      if (!checkRateLimit(user.userId, 20, 60 * 60 * 1000)) { // 20 reports per hour
        return errorResponse('Too many AI report requests. Please try again later.', 429);
      }
      const body = await req.json();

      if (!body.attemptId) {
        return errorResponse('Attempt ID is required', 400);
      }

      const report = await aiService.generateStudentReport(body.attemptId);
      return successResponse(report, 'AI Performance report generated successfully');
    } catch (error) {
      return handleRouteError(error);
    }
  }
}

export const aiController = new AIController();
