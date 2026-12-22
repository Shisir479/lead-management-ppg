import { query } from '@/lib/db';

export type NotificationCategory = 'lead' | 'followup' | 'sales' | 'team' | 'system';

export async function createAndEmitNotification(input: {
  organizationId: string;
  userId?: string | null;
  category: NotificationCategory;
  title: string;
  message: string;
  linkUrl?: string | null;
}) {
  try {
    const res = await query<{
      id: string;
      category: NotificationCategory;
      title: string;
      message: string;
      link_url: string | null;
      is_read: boolean;
      created_at: string;
    }>(
      `INSERT INTO notifications (organization_id, user_id, category, title, message, link_url)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, category, title, message, link_url, is_read, created_at`,
      [
        input.organizationId,
        input.userId || null,
        input.category,
        input.title,
        input.message,
        input.linkUrl || null,
      ]
    );

    const notification = res.rows[0];
    const io = (globalThis as unknown as { __io?: { to: (room: string) => { emit: (ev: string, data: unknown) => void } } }).__io;

    if (io && notification) {
      const targetRoom = input.userId
        ? `user:${input.userId}`
        : `org:${input.organizationId}`;
      io.to(targetRoom).emit('notification:new', notification);
    }

    return notification;
  } catch (err) {
    console.error('[REALTIME] Failed to create/emit notification:', err);
    return null;
  }
}
