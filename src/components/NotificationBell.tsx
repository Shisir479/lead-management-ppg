'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck } from 'lucide-react';
import { io } from 'socket.io-client';

interface NotificationItem {
  id: string;
  category: string;
  title: string;
  message: string;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export function NotificationBell() {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState<NotificationItem | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await fetch('/api/notifications');
      if (res.ok && active) {
        const data = await res.json();
        setItems(data.notifications || []);
        setUnread(data.unreadCount || 0);
      }
    })();

    const socket = io({
      path: '/api/socketio',
      withCredentials: true,
      reconnectionAttempts: 5,
    });

    socket.on('notification:new', (notif: NotificationItem) => {
      if (!active) return;
      setItems((prev) => [notif, ...prev.slice(0, 29)]);
      setUnread((u) => u + 1);
      setToast(notif);
      setTimeout(() => setToast(null), 5000);
    });

    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  async function markAllRead() {
    const res = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mark_all: true }),
    });
    if (res.ok) {
      setItems((prev) => prev.map((i) => ({ ...i, is_read: true })));
      setUnread(0);
    }
  }

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative p-2 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white transition"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 px-1.5 py-0.2 rounded-full bg-rose-600 text-white text-[10px] font-bold">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[calc(100vw-2rem)] bg-white text-slate-900 rounded-xl shadow-lg border border-slate-200 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
            <span className="text-xs font-bold uppercase text-slate-700">Notifications</span>
            {unread > 0 && (
              <button
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
              >
                <CheckCheck className="w-3 h-3" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
            {items.length === 0 ? (
              <div className="p-4 text-xs text-slate-500 text-center">No notifications yet.</div>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  className={`p-3 text-xs ${n.is_read ? 'bg-white' : 'bg-blue-50/60'}`}
                >
                  {n.link_url ? (
                    <Link
                      href={n.link_url}
                      onClick={() => setOpen(false)}
                      className="font-semibold text-blue-600 hover:underline block"
                    >
                      {n.title}
                    </Link>
                  ) : (
                    <div className="font-semibold text-slate-800">{n.title}</div>
                  )}
                  <p className="text-slate-600 mt-0.5">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-xs bg-slate-900 text-white p-4 rounded-xl shadow-lg border border-slate-700 text-xs">
          <div className="font-bold">{toast.title}</div>
          <div className="text-slate-300 mt-1">{toast.message}</div>
        </div>
      )}
    </div>
  );
}
