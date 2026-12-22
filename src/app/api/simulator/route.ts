import { NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/auth';
import { processIncomingLead } from '@/lib/lead-processor';
import { isValidCategory, isValidSource } from '@/lib/validation';

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (user.role !== 'admin') {
    return NextResponse.json(
      { error: 'Only Admins can run the Lead Simulator.' },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    if (!name) {
      return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 });
    }
    if (!isValidSource(body.source)) {
      return NextResponse.json({ error: 'Invalid source.' }, { status: 400 });
    }
    if (body.business_category && !isValidCategory(body.business_category)) {
      return NextResponse.json({ error: 'Invalid business category.' }, { status: 400 });
    }

    const result = await processIncomingLead(
      {
        name,
        phone: body.phone || null,
        email: body.email || null,
        source: body.source,
        external_id: `sim_${Date.now()}`,
        business_category: body.business_category || 'real_estate',
        interested_product_or_project: body.interested_product_or_project || null,
        message_text: body.message || null,
      },
      user.id
    );

    return NextResponse.json({
      lead: result.lead,
      isDuplicate: result.isDuplicate,
    });
  } catch (error) {
    console.error('[SIMULATOR] Error:', error);
    return NextResponse.json({ error: 'Simulation failed.' }, { status: 500 });
  }
}
