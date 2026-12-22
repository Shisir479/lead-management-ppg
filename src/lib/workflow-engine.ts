import { query } from '@/lib/db';
import { createAndEmitNotification } from '@/lib/realtime';

export const ALLOWED_TRIGGERS = [
  'lead.created',
  'lead.assigned',
  'lead.status_changed',
  'lead.converted',
  'followup.created',
  'followup.overdue',
  'sale.plot_booked',
  'sale.order_created',
  'customer.created',
] as const;

export const ALLOWED_ACTIONS = [
  'notify_admin',
  'add_note',
  'create_followup',
  'change_status',
] as const;

export interface WorkflowCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'gt' | 'lt' | 'contains';
  value: string;
}

export interface WorkflowAction {
  type: (typeof ALLOWED_ACTIONS)[number];
  params: Record<string, string>;
}

export function evaluateConditions(
  payload: Record<string, unknown>,
  conditions: WorkflowCondition[],
  logic: 'AND' | 'OR'
): boolean {
  if (!conditions || conditions.length === 0) return true;

  const results = conditions.map((c) => {
    const raw = payload[c.field];
    const actual = raw === null || raw === undefined ? '' : String(raw);
    const target = String(c.value ?? '');

    switch (c.operator) {
      case 'equals':
        return actual.toLowerCase() === target.toLowerCase();
      case 'not_equals':
        return actual.toLowerCase() !== target.toLowerCase();
      case 'contains':
        return actual.toLowerCase().includes(target.toLowerCase());
      case 'gt':
        return Number(actual) > Number(target);
      case 'lt':
        return Number(actual) < Number(target);
      default:
        return false;
    }
  });

  return logic === 'OR' ? results.some(Boolean) : results.every(Boolean);
}

export async function runWorkflowsForEvent(input: {
  organizationId: string;
  trigger: string;
  entityId: string;
  payload: Record<string, unknown>;
  depth?: number;
}) {
  const depth = input.depth ?? 0;
  if (depth > 2) {
    console.warn(`[WORKFLOW] Loop guard triggered at depth=${depth} for ${input.trigger}`);
    return;
  }

  const wfRes = await query<{
    id: string;
    name: string;
    condition_logic: 'AND' | 'OR';
    conditions: WorkflowCondition[];
    actions: WorkflowAction[];
  }>(
    `SELECT id, name, condition_logic, conditions, actions
     FROM workflows
     WHERE organization_id = $1 AND trigger_type = $2 AND is_active = true`,
    [input.organizationId, input.trigger]
  );

  for (const wf of wfRes.rows) {
    const idempotencyKey = `${wf.id}:${input.trigger}:${input.entityId}:${depth}`;
    try {
      const matched = evaluateConditions(
        input.payload,
        Array.isArray(wf.conditions) ? wf.conditions : [],
        wf.condition_logic || 'AND'
      );

      if (!matched) {
        await query(
          `INSERT INTO workflow_executions (organization_id, workflow_id, trigger_event, entity_id, idempotency_key, status)
           VALUES ($1, $2, $3, $4, $5, 'skipped') ON CONFLICT (idempotency_key) DO NOTHING`,
          [input.organizationId, wf.id, input.trigger, input.entityId, idempotencyKey]
        );
        continue;
      }

      const actions = Array.isArray(wf.actions) ? wf.actions : [];
      for (const action of actions) {
        if (action.type === 'notify_admin') {
          await createAndEmitNotification({
            organizationId: input.organizationId,
            category: 'system',
            title: action.params?.title || `Workflow: ${wf.name}`,
            message: action.params?.message || `Triggered by ${input.trigger}`,
          });
        } else if (action.type === 'add_note' && input.entityId) {
          await query(
            `INSERT INTO lead_notes (lead_id, note) VALUES ($1, $2)`,
            [input.entityId, action.params?.note || `Automated note (${wf.name})`]
          );
        }
      }

      await query(
        `INSERT INTO workflow_executions (organization_id, workflow_id, trigger_event, entity_id, idempotency_key, status)
         VALUES ($1, $2, $3, $4, $5, 'success') ON CONFLICT (idempotency_key) DO NOTHING`,
        [input.organizationId, wf.id, input.trigger, input.entityId, idempotencyKey]
      );
    } catch (err) {
      await query(
        `INSERT INTO workflow_executions (organization_id, workflow_id, trigger_event, entity_id, idempotency_key, status, error_message)
         VALUES ($1, $2, $3, $4, $5, 'failed', $6) ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          input.organizationId,
          wf.id,
          input.trigger,
          input.entityId,
          idempotencyKey,
          String((err as Error).message || err).slice(0, 500),
        ]
      );
    }
  }
}
