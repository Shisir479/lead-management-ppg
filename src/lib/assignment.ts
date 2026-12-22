import { getPool } from '@/lib/db';

/**
 * Assigns a lead to the next active sales executive ('agent' role) using
 * PostgreSQL row-level locking (FOR UPDATE) on round_robin_state to prevent
 * race conditions under concurrent webhook deliveries.
 */
export async function assignLeadRoundRobin(
  leadId: string,
  assignedBy: string | null = null,
  reason = 'round_robin'
): Promise<string | null> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');

    // Lock the single-row round-robin state
    const stateRes = await client.query<{ last_assigned_agent_id: string | null }>(
      `SELECT last_assigned_agent_id FROM round_robin_state WHERE id = 1 FOR UPDATE`
    );
    const lastAgentId = stateRes.rows[0]?.last_assigned_agent_id ?? null;

    // Fetch all active sales executives ('agent' role)
    const agentsRes = await client.query<{ id: string }>(
      `SELECT id FROM users WHERE role = 'agent' AND is_active = true ORDER BY created_at ASC, id ASC`
    );
    const agents = agentsRes.rows;

    if (agents.length === 0) {
      await client.query('COMMIT');
      return null;
    }

    const lastIdx = lastAgentId ? agents.findIndex((a) => a.id === lastAgentId) : -1;
    const nextAgentId = agents[(lastIdx + 1) % agents.length].id;

    await client.query(
      `UPDATE leads SET assigned_agent_id = $1 WHERE id = $2`,
      [nextAgentId, leadId]
    );

    await client.query(
      `UPDATE round_robin_state SET last_assigned_agent_id = $1, updated_at = NOW() WHERE id = 1`,
      [nextAgentId]
    );

    await client.query(
      `INSERT INTO lead_assignment_history (lead_id, from_agent_id, to_agent_id, assigned_by, reason)
       VALUES ($1, NULL, $2, $3, $4)`,
      [leadId, nextAgentId, assignedBy, reason]
    );

    await client.query('COMMIT');
    return nextAgentId;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
