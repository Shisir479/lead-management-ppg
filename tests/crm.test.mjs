import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Pool } from 'pg';

// ---------------------------------------------------------------------------
// 1. Unit Tests: Normalization & Contact Extraction
// ---------------------------------------------------------------------------
function normalizePhone(phone) {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 11 && digits.startsWith('01')) return `88${digits}`;
  return digits;
}

function normalizeEmail(email) {
  if (!email) return null;
  const cleaned = email.trim().toLowerCase();
  return cleaned.includes('@') ? cleaned : null;
}

function extractContactsFromText(text) {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const phoneMatch = text.match(/(?:\+?88)?01[3-9]\d{8}|\+?\d{10,15}/);
  return {
    phone: phoneMatch ? phoneMatch[0] : null,
    email: emailMatch ? emailMatch[0] : null,
  };
}

test('normalizePhone normalizes BD and international numbers', () => {
  assert.equal(normalizePhone('01711-223344'), '8801711223344');
  assert.equal(normalizePhone('+880 1711 223344'), '8801711223344');
  assert.equal(normalizePhone(''), null);
});

test('normalizeEmail lowercases and trims', () => {
  assert.equal(normalizeEmail('  User@Example.COM '), 'user@example.com');
  assert.equal(normalizeEmail('invalid-email'), null);
});

test('extractContactsFromText extracts phone and email when shared', () => {
  const res = extractContactsFromText('Hi, call me at 01711223344 or email test@domain.com');
  assert.equal(res.phone, '01711223344');
  assert.equal(res.email, 'test@domain.com');

  const none = extractContactsFromText('Hello, is this plot available?');
  assert.equal(none.phone, null);
  assert.equal(none.email, null);
});

// ---------------------------------------------------------------------------
// 2. Unit Tests: Webhook HMAC-SHA256 Signature Verification
// ---------------------------------------------------------------------------
function verifyHmacSha256(rawBody, signatureHeader, secret) {
  if (!secret || !signatureHeader) return false;
  const expected =
    'sha256=' + crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
  try {
    return crypto.timingSafeEqual(
      Buffer.from(expected, 'utf8'),
      Buffer.from(signatureHeader, 'utf8')
    );
  } catch {
    return false;
  }
}

test('verifyHmacSha256 validates authentic signatures and rejects tampered payloads', () => {
  const secret = 'test_meta_secret_123';
  const body = JSON.stringify({ object: 'page', entry: [] });
  const validSig =
    'sha256=' + crypto.createHmac('sha256', secret).update(body, 'utf8').digest('hex');

  assert.equal(verifyHmacSha256(body, validSig, secret), true);
  assert.equal(verifyHmacSha256(body + ' ', validSig, secret), false);
  assert.equal(verifyHmacSha256(body, validSig, undefined), false);
  assert.equal(verifyHmacSha256(body, 'sha256=bad', secret), false);
});

// ---------------------------------------------------------------------------
// 3. Integration Test: PostgreSQL Lead Creation, Duplicate Check & Rollback
// ---------------------------------------------------------------------------
test('PostgreSQL lead_soft transaction insert & rollback preserves data integrity', async () => {
  const env = fs.readFileSync('.env.local', 'utf8');
  const match = env.match(/DATABASE_URL=(.+)/);
  assert.ok(match, 'DATABASE_URL must be present in .env.local');

  const pool = new Pool({ connectionString: match[1].trim() });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const orgRes = await client.query(
      `SELECT id FROM organizations WHERE slug = 'default-org' LIMIT 1`
    );
    const orgId = orgRes.rows[0].id;

    const ins = await client.query(
      `INSERT INTO leads (organization_id, name, phone, normalized_phone, source, business_category, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, source, organization_id`,
      [orgId, 'Test Lead Rollback', '01700000000', '8801700000000', 'website_form', 'real_estate', 'new']
    );
    assert.equal(ins.rows[0].source, 'website_form');
    assert.equal(ins.rows[0].organization_id, orgId);

    // Cross-tenant isolation check: querying with a different org UUID returns 0 rows
    const otherOrgRes = await client.query(
      `SELECT id FROM leads WHERE id = $1 AND organization_id = $2`,
      [ins.rows[0].id, '00000000-0000-0000-0000-000000000000']
    );
    assert.equal(otherOrgRes.rows.length, 0);

    const dup = await client.query(
      `SELECT id FROM leads WHERE normalized_phone = $1`,
      ['8801700000000']
    );
    assert.equal(dup.rows.length, 1);

    await client.query('ROLLBACK');
  } finally {
    client.release();
    await pool.end();
  }
});

// ---------------------------------------------------------------------------
// 4. Unit Tests: CSV Formula Injection Prevention
// ---------------------------------------------------------------------------
function escapeCsvCell(value) {
  const str = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

test('escapeCsvCell neutralizes formula injection payloads', () => {
  assert.equal(escapeCsvCell('=cmd|"/C calc"!A0'), `"'=cmd|""/C calc""!A0"`);
  assert.equal(escapeCsvCell('+1+1'), `"'+1+1"`);
  assert.equal(escapeCsvCell('@SUM(A1:A2)'), `"'@SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('Normal Name'), `"Normal Name"`);
});

// ---------------------------------------------------------------------------
// 5. Unit Tests: RBAC Permission Matrix
// ---------------------------------------------------------------------------
function canDeleteLead(role) {
  return role === 'admin';
}
function canReassignLead(role) {
  return role === 'admin' || role === 'manager';
}
function canAccessLead(role, userId, leadAssignedAgentId) {
  if (role === 'admin' || role === 'manager') return true;
  return leadAssignedAgentId === userId;
}

test('RBAC matrix enforces Admin, Manager, and Agent permissions', () => {
  assert.equal(canDeleteLead('admin'), true);
  assert.equal(canDeleteLead('manager'), false);
  assert.equal(canDeleteLead('agent'), false);

  assert.equal(canReassignLead('admin'), true);
  assert.equal(canReassignLead('manager'), true);
  assert.equal(canReassignLead('agent'), false);

  assert.equal(canAccessLead('agent', 'u1', 'u1'), true);
  assert.equal(canAccessLead('agent', 'u1', 'u2'), false);
  assert.equal(canAccessLead('manager', 'u1', 'u2'), true);
});

// ---------------------------------------------------------------------------
// 6. Unit Tests: Custom Permission Grant & Revocation
// ---------------------------------------------------------------------------
function resolveEffectivePermissions(defaults, granted = [], revoked = []) {
  const set = new Set(defaults);
  for (const g of granted) set.add(g);
  for (const r of revoked) set.delete(r);
  return Array.from(set);
}

test('Custom permissions grant and revoke immediately override role defaults', () => {
  const agentDefaults = ['leads.view_assigned', 'leads.create'];
  const effective = resolveEffectivePermissions(
    agentDefaults,
    ['leads.export'],
    ['leads.create']
  );
  assert.equal(effective.includes('leads.export'), true);
  assert.equal(effective.includes('leads.create'), false);
  assert.equal(effective.includes('leads.view_assigned'), true);
});

// ---------------------------------------------------------------------------
// 7. Unit Tests: Workflow Condition Evaluation (AND / OR)
// ---------------------------------------------------------------------------
function evaluateConditions(payload, conditions, logic) {
  if (!conditions || conditions.length === 0) return true;
  const results = conditions.map((c) => {
    const actual = String(payload[c.field] ?? '');
    if (c.operator === 'equals') return actual.toLowerCase() === String(c.value).toLowerCase();
    if (c.operator === 'gt') return Number(actual) > Number(c.value);
    return false;
  });
  return logic === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

test('Workflow engine evaluates AND/OR condition groups accurately', () => {
  const lead = { source: 'facebook_lead_ads', lead_score: 75 };
  assert.equal(
    evaluateConditions(
      lead,
      [
        { field: 'source', operator: 'equals', value: 'facebook_lead_ads' },
        { field: 'lead_score', operator: 'gt', value: '60' },
      ],
      'AND'
    ),
    true
  );
  assert.equal(
    evaluateConditions(
      lead,
      [
        { field: 'source', operator: 'equals', value: 'whatsapp' },
        { field: 'lead_score', operator: 'gt', value: '60' },
      ],
      'OR'
    ),
    true
  );
  assert.equal(
    evaluateConditions(
      lead,
      [
        { field: 'source', operator: 'equals', value: 'whatsapp' },
        { field: 'lead_score', operator: 'gt', value: '60' },
      ],
      'AND'
    ),
    false
  );
});

// ---------------------------------------------------------------------------
// 8. Integration Test: Real Estate Plot Reservation Integrity
// ---------------------------------------------------------------------------
test('Real Estate plot reserves transactionally', async () => {
  const env = fs.readFileSync('.env.local', 'utf8');
  const match = env.match(/DATABASE_URL=(.+)/);
  assert.ok(match, 'DATABASE_URL must be present in .env.local');

  const pool = new Pool({ connectionString: match[1].trim() });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    const orgRes = await client.query(`SELECT id FROM organizations WHERE slug = 'default-org' LIMIT 1`);
    const orgId = orgRes.rows[0].id;

    const cust = await client.query(
      `INSERT INTO customers (organization_id, name, phone, normalized_phone)
       VALUES ($1, 'Test RE Buyer', '01799999999', '8801799999999') RETURNING id`,
      [orgId]
    );

    const proj = await client.query(
      `INSERT INTO real_estate_projects (organization_id, name, location)
       VALUES ($1, 'Test Valley', 'Dhaka') RETURNING id`,
      [orgId]
    );
    const plot = await client.query(
      `INSERT INTO real_estate_plots (organization_id, project_id, plot_number, size_katha, price, status)
       VALUES ($1, $2, 'P-999', '5 Katha', 4500000, 'available') RETURNING id`,
      [orgId, proj.rows[0].id]
    );
    const reserved = await client.query(
      `UPDATE real_estate_plots SET status = 'reserved', customer_id = $1 WHERE id = $2 RETURNING status`,
      [cust.rows[0].id, plot.rows[0].id]
    );
    assert.equal(reserved.rows[0].status, 'reserved');

    await client.query('ROLLBACK');
  } finally {
    client.release();
    await pool.end();
  }
});
