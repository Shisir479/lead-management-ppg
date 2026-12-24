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
  console.log('[WEBHOOK:META] POST received', {
    hasSignature: Boolean(request.headers.get('x-hub-signature-256')),
    hasSecret: Boolean(process.env.META_APP_SECRET),
  });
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
      // 1. Facebook Lead Ads (leadgen) events
      if (Array.isArray(entry.changes)) {
        for (const change of entry.changes) {
          if (change.field !== 'leadgen') continue;
          const leadgenId = change.value?.leadgen_id;
          const pageId = change.value?.page_id;
          const formId = change.value?.form_id;

          console.log('[WEBHOOK:META] leadgen event', {
            field: change.field,
            page_id: pageId,
            form_id: formId,
            leadgen_id: leadgenId,
          });

          if (!leadgenId || isDuplicateWebhookEvent(leadgenId)) continue;

          // Skip Meta's synthetic Webhooks Dashboard placeholder ID
          if (String(leadgenId) === '444444444444') {
            console.info('[WEBHOOK:META] Ignoring synthetic placeholder leadgen_id 444444444444');
            continue;
          }

          const pageToken = process.env.META_PAGE_ACCESS_TOKEN;
          if (!pageToken) {
            console.warn('[WEBHOOK:META] Missing META_PAGE_ACCESS_TOKEN for leadgen retrieval');
            continue;
          }

          const graphRes = await fetch(
            `https://graph.facebook.com/v21.0/${encodeURIComponent(leadgenId)}?fields=id,created_time,field_data&access_token=${encodeURIComponent(pageToken)}`
          );
          if (!graphRes.ok) {
            const errBody = await graphRes.json().catch(() => ({}));
            const metaErr = errBody?.error || {};
            console.error('[WEBHOOK:META] Graph API error:', {
              status: graphRes.status,
              leadgenId,
              message: metaErr.message,
              code: metaErr.code,
              error_subcode: metaErr.error_subcode,
              fbtrace_id: metaErr.fbtrace_id,
            });
            continue;
          }

          const leadData = await graphRes.json();
          const fields: Record<string, string> = {};
          for (const item of Array.isArray(leadData.field_data) ? leadData.field_data : []) {
            if (item.name && Array.isArray(item.values) && item.values[0]) {
              fields[String(item.name).toLowerCase()] = String(item.values[0]);
            }
          }

          await processIncomingLead({
            name: fields.full_name || fields.name || `FB Lead ${leadgenId}`,
            phone: fields.phone_number || fields.phone || null,
            email: fields.email || null,
            source: 'facebook_lead_ads',
            external_id: leadgenId,
            event_id: leadgenId,
          });
        }
      }

      // 2. Messenger / Instagram messaging events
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
