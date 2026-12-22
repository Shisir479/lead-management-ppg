import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { answerCrmQuestion } from '@/lib/ai-engine';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user || !user.active_org_id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const rl = checkRateLimit(`ai-chat:${user.id}`, 20, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'AI chat rate limit exceeded.' }, { status: 429 });
  }

  const body = await request.json();
  const question = String(body.question || '').trim();
  if (!question) {
    return NextResponse.json({ error: 'Question is required.' }, { status: 400 });
  }

  const answer = await answerCrmQuestion(question, user);
  return NextResponse.json({ answer });
}
