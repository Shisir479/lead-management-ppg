import { NextResponse } from 'next/server';
import {
  isDuplicateWebhookEvent,
  processIncomingLead,
  verifyHmacSha256,
} from '@/lib/lead-processor';

export async function POST(request: Request) {
  const secret = process.env.TIKTOK_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'TikTok webhook not configured.' }, { status: 503 });
  }

  const rawBody = await request.text();
  const signature = request.headers.get('x-tiktok-signature');
  if (!verifyHmacSha256(rawBody, signature, secret)) {
    console.warn('[WEBHOOK:TIKTOK] Invalid signature');
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
  }

  try {
    const body = JSON.parse(rawBody);
    const eventId = body.event_id || body.lead_id;
    if (isDuplicateWebhookEvent(eventId)) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    await processIncomingLead({
      name: String(body.name || 'TikTok Lead'),
      phone: body.phone || null,
      email: body.email || null,
      source: 'tiktok_lead_gen',
      external_id: body.lead_id || null,
      interested_product_or_project: body.product || null,
      message_text: body.message || null,
      event_id: eventId,
    });

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('[WEBHOOK:TIKTOK] Processing error:', error);
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
}
