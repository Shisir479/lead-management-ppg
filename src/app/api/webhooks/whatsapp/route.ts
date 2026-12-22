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

  const expectedToken = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expectedToken) {
    return NextResponse.json({ error: 'WhatsApp webhook not configured.' }, { status: 503 });
  }

  if (mode === 'subscribe' && token === expectedToken && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
}

export async function POST(request: Request) {
  const secret = process.env.META_APP_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'WhatsApp webhook not configured.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-hub-signature-256');
  if (!verifyHmacSha256(rawBody, signature, secret)) {
    console.warn('[WEBHOOK:WHATSAPP] Invalid signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawBody);
    const entries = Array.isArray(body.entry) ? body.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        const value = change.value;
        const messages = Array.isArray(value?.messages) ? value.messages : [];
        const contacts = Array.isArray(value?.contacts) ? value.contacts : [];

        for (const msg of messages) {
          if (isDuplicateWebhookEvent(msg.id)) continue;

          const waId = msg.from;
          const contactName = contacts[0]?.profile?.name || `WhatsApp ${waId}`;
          const text = msg.text?.body || '';

          await processIncomingLead({
            name: contactName,
            phone: waId,
            source: 'whatsapp',
            external_id: `wa_${waId}`,
            message_text: text,
            event_id: msg.id,
          });
        }
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[WEBHOOK:WHATSAPP] Processing error:', error);
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
}
