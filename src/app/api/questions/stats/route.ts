import { requireMinRole, success } from '@/lib/api-utils';
import prisma from '@/lib/prisma';
import { NextResponse } from 'next/server';

const COMPLETED_STATUSES = ['submitted', 'auto_submitted', 'expired'] as const;

interface StatBucket {
  assignedCount: number;
  answeredCount: number;
  blankCount: number;
  countA: number;
  countB: number;
  countC: number;
  countD: number;
  correctCount: number;
  pValue: number | null;
}

function emptyBucket(): StatBucket {
  return {
    assignedCount: 0,
    answeredCount: 0,
    blankCount: 0,
    countA: 0,
    countB: 0,
    countC: 0,
    countD: 0,
    correctCount: 0,
    pValue: null,
  };
}

function finalizeBucket(b: StatBucket): StatBucket {
  const blank = Math.max(0, b.assignedCount - b.answeredCount);
  const p = b.answeredCount > 0 ? Number((b.correctCount / b.answeredCount).toFixed(4)) : null;
  return { ...b, blankCount: blank, pValue: p };
}

/**
 * GET /api/questions/stats
 * - ?questionId=<id> : Thống kê chi tiết 1 câu hỏi (tích lũy toàn hệ thống + phân tách theo từng phiên thi)
 * - ?sessionId=<id>  : Thống kê toàn bộ các câu hỏi đã giao trong 1 phiên thi cụ thể (cả đề ngẫu nhiên lẫn đề cố định)
 */
export async function GET(request: Request) {
  try {
    const user = await requireMinRole(request, 'teacher');
    if (user instanceof NextResponse) return user;

    const url = new URL(request.url);
    const questionId = url.searchParams.get('questionId')?.trim();
    const sessionId = url.searchParams.get('sessionId')?.trim();

    if (questionId) {
      // Single question: cumulative + per-session breakdown
      const attemptQuestions = await prisma.examAttemptQuestion.findMany({
        where: {
          questionId,
          attempt: {
            status: { in: [...COMPLETED_STATUSES] },
            ...(sessionId ? { sessionId } : {}),
          },
        },
        select: {
          id: true,
          attemptId: true,
          attempt: {
            select: {
              sessionId: true,
              session: { select: { id: true, name: true, examMode: true, createdAt: true } },
            },
          },
          answers: {
            select: { originalOption: true, isCorrect: true },
            take: 1,
          },
        },
      });

      const cumulative = emptyBucket();
      const sessionMap = new Map<
        string,
        { sessionId: string; sessionName: string; examMode: string; createdAt: Date; bucket: StatBucket }
      >();

      for (const aq of attemptQuestions) {
        const sid = aq.attempt.sessionId;
        if (!sessionMap.has(sid)) {
          sessionMap.set(sid, {
            sessionId: sid,
            sessionName: aq.attempt.session.name,
            examMode: aq.attempt.session.examMode || 'random_per_student',
            createdAt: aq.attempt.session.createdAt,
            bucket: emptyBucket(),
          });
        }
        const sEntry = sessionMap.get(sid)!;

        cumulative.assignedCount += 1;
        sEntry.bucket.assignedCount += 1;

        const ans = aq.answers[0];
        const orig = ans?.originalOption;
        if (orig === 'A' || orig === 'B' || orig === 'C' || orig === 'D') {
          cumulative.answeredCount += 1;
          sEntry.bucket.answeredCount += 1;
          const key = `count${orig}` as 'countA' | 'countB' | 'countC' | 'countD';
          cumulative[key] += 1;
          sEntry.bucket[key] += 1;
          if (ans?.isCorrect) {
            cumulative.correctCount += 1;
            sEntry.bucket.correctCount += 1;
          }
        }
      }

      const bySession = Array.from(sessionMap.values())
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((s) => ({
          sessionId: s.sessionId,
          sessionName: s.sessionName,
          examMode: s.examMode,
          ...finalizeBucket(s.bucket),
        }));

      return success({
        questionId,
        cumulative: finalizeBucket(cumulative),
        bySession,
      });
    }

    if (sessionId) {
      // All questions assigned in a specific session (works for BOTH fixed and random sessions!)
      const [session, attemptQuestions] = await Promise.all([
        prisma.examSession.findUnique({
          where: { id: sessionId },
          select: { id: true, name: true, examMode: true },
        }),
        prisma.examAttemptQuestion.findMany({
          where: {
            attempt: { sessionId, status: { in: [...COMPLETED_STATUSES] } },
          },
          select: {
            questionId: true,
            question: {
              select: {
                id: true,
                questionCode: true,
                contentDomain: true,
                bloomLevel: true,
                sourceReference: true,
                correctOption: true,
                questionText: true,
              },
            },
            answers: {
              select: { originalOption: true, isCorrect: true },
              take: 1,
            },
          },
        }),
      ]);

      const byQ = new Map<
        string,
        {
          questionId: string;
          questionCode: string;
          contentDomain: string | null;
          bloomLevel: string | null;
          sourceReference: string | null;
          correctOption: string;
          questionText: string;
          bucket: StatBucket;
        }
      >();

      for (const aq of attemptQuestions) {
        const q = aq.question;
        if (!byQ.has(q.id)) {
          byQ.set(q.id, {
            questionId: q.id,
            questionCode: q.questionCode,
            contentDomain: q.contentDomain,
            bloomLevel: q.bloomLevel,
            sourceReference: q.sourceReference,
            correctOption: q.correctOption || 'A',
            questionText: q.questionText,
            bucket: emptyBucket(),
          });
        }
        const entry = byQ.get(q.id)!;
        entry.bucket.assignedCount += 1;

        const ans = aq.answers[0];
        const orig = ans?.originalOption;
        if (orig === 'A' || orig === 'B' || orig === 'C' || orig === 'D') {
          entry.bucket.answeredCount += 1;
          const key = `count${orig}` as 'countA' | 'countB' | 'countC' | 'countD';
          entry.bucket[key] += 1;
          if (ans?.isCorrect) entry.bucket.correctCount += 1;
        }
      }

      const items = Array.from(byQ.values())
        .sort((a, b) => a.questionCode.localeCompare(b.questionCode))
        .map((e) => ({
          questionId: e.questionId,
          questionCode: e.questionCode,
          contentDomain: e.contentDomain,
          bloomLevel: e.bloomLevel,
          sourceReference: e.sourceReference,
          correctOption: e.correctOption,
          questionText: e.questionText,
          ...finalizeBucket(e.bucket),
        }));

      return success({
        session,
        totalQuestionsTested: items.length,
        items,
      });
    }

    return NextResponse.json({ error: 'Cần truyền questionId hoặc sessionId.' }, { status: 400 });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: 'Lỗi hệ thống.' }, { status: 500 });
  }
}
