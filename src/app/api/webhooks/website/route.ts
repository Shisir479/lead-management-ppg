import { NextResponse } from 'next/server';
import { processIncomingLead } from '@/lib/lead-processor';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(request: Request) {
  const secret = process.env.WEBSITE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Website webhook not configured.' }, { status: 503 });
  }

  const ip = getClientIp(request);
  const rl = checkRateLimit(`webhook:website:${ip}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json({ error: 'Rate limit exceeded.' }, { status: 429 });
  }

  const providedSecret = request.headers.get('x-webhook-secret');
  if (providedSecret !== secret) {
    return NextResponse.json({ error: 'Invalid webhook secret' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Name is required.' }, { status: 400 });
    }

    const result = await processIncomingLead({
      name,
      phone: body.phone || null,
      email: body.email || null,
      source: 'website_form',
      business_category: body.business_category || 'real_estate',
      interested_product_or_project: body.interested_product_or_project || null,
      budget: body.budget || null,
      location: body.location || null,
      message_text: body.message || null,
    });

    return NextResponse.json(
      { received: true, leadId: result.lead.id, isDuplicate: result.isDuplicate },
      { status: 201 }
    );
  } catch (error) {
    console.error('[WEBHOOK:WEBSITE] Processing error:', error);
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
  }
}
