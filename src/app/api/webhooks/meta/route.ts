import { NextResponse } from 'next/server';
import {
  isDuplicateWebhookEvent,
  processIncomingLead,
  verifyHmacSha256,
} from '@/lib/lead-processor';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const mode = searchParams.get('hub.mode');
  const token = searchParams.get('hub.verify_token');
  const challenge = searchParams.get('hub.challenge');

  const expectedToken = process.env.META_VERIFY_TOKEN;
  if (!expectedToken) {
    return NextResponse.json({ error: 'Meta webhook not configured.' }, { status: 503 });
  }

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.META_APP_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Meta webhook not configured.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-hub-signature-256');
  if (!verifyHmacSha256(rawBody, signature, secret)) {
    console.warn('[WEBHOOK:META] Invalid signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawBody);
    const entries = Array.isArray(body.entry) ? body.entry : [];

    for (const entry of entries) {
      // Messenger / Instagram messaging events
      if (Array.isArray(entry.messaging)) {
        for (const msgEvent of entry.messaging) {
          const eventId = msgEvent.message?.mid;
          if (isDuplicateWebhookEvent(eventId)) continue;

          const text = msgEvent.message?.text;
          const senderId = msgEvent.sender?.id;
          if (!text || !senderId) continue;

          const source = body.object === 'instagram' ? 'instagram_dm' : 'facebook_messenger';
          await processIncomingLead({
            name: `${source === 'instagram_dm' ? 'IG' : 'FB'} User ${senderId}`,
            source,
            external_id: senderId,
            message_text: text,
            event_id: eventId,
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[WEBHOOK:META] Processing error:', error);
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
}
