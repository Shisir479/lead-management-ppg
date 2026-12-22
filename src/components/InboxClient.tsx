'use client';

import { useEffect, useState } from 'react';
import { MessageSquare, Search, Send } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';

interface Conversation {
  id: string;
  channel: string;
  contact_name: string;
  contact_identifier: string | null;
  status: string;
  priority: string;
  unread_count: number;
  last_message_at: string;
}

interface ConvMessage {
  id: string;
  direction: 'inbound' | 'outbound';
  body: string;
  delivery_status: string;
  created_at: string;
}

export function InboxClient() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selected, setSelected] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<ConvMessage[]>([]);
  const [channel, setChannel] = useState('all');
  const [search, setSearch] = useState('');
  const [reply, setReply] = useState('');
  const [warning, setWarning] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      const params = new URLSearchParams();
      if (channel !== 'all') params.set('channel', channel);
      if (search.trim()) params.set('search', search.trim());
      const res = await fetch(`/api/inbox?${params.toString()}`);
      if (res.ok && active) {
        const data = await res.json();
        setConversations(data.conversations || []);
      }
    })();
    return () => {
      active = false;
    };
  }, [channel, search]);

  async function selectConversation(c: Conversation) {
    setSelected(c);
    setWarning('');
    const res = await fetch(`/api/inbox/${c.id}`);
    if (res.ok) {
      const data = await res.json();
      setMessages(data.messages || []);
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !reply.trim()) return;
    const res = await fetch('/api/inbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversation_id: selected.id, body: reply.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessages((prev) => [...prev, data.message]);
      setReply('');
      if (data.warning) setWarning(data.warning);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Omnichannel Inbox"
        description="Unified conversations across WhatsApp, Messenger, Instagram DM, and Email."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Inbox' }]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[540px]">
        {/* Left Column: Conversation List */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          <div className="p-3 border-b border-slate-200 space-y-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search conversations..."
                className="w-full pl-9 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="all">All Channels</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="facebook_messenger">Facebook Messenger</option>
              <option value="instagram_dm">Instagram DM</option>
              <option value="email">Email</option>
            </select>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {conversations.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No conversations yet. Incoming webhook messages will appear here.
              </div>
            ) : (
              conversations.map((c) => (
                <button
                  key={c.id}
                  onClick={() => selectConversation(c)}
                  className={`w-full text-left p-3.5 hover:bg-slate-50 transition ${
                    selected?.id === c.id ? 'bg-blue-50/70' : ''
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="font-semibold text-sm text-slate-900">{c.contact_name}</span>
                    {c.unread_count > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-blue-600 text-white text-[10px]">
                        {c.unread_count}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5 capitalize">
                    {c.channel.replace(/_/g, ' ')} • {c.status}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Center Column: Thread & Composer */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 flex flex-col overflow-hidden">
          {!selected ? (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-400 text-xs p-6">
              <MessageSquare className="w-8 h-8 mb-2 opacity-40" />
              Select a conversation to view messages
            </div>
          ) : (
            <>
              <div className="p-3.5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm text-slate-900">{selected.contact_name}</div>
                  <div className="text-[11px] text-slate-500 capitalize">
                    {selected.channel.replace(/_/g, ' ')}
                  </div>
                </div>
                <StatusBadge status={selected.status} />
              </div>

              <div className="flex-1 p-4 space-y-2.5 overflow-y-auto">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={`max-w-[80%] p-3 rounded-xl text-xs ${
                      m.direction === 'outbound'
                        ? 'ml-auto bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div>{m.body}</div>
                    <div className="text-[10px] opacity-75 mt-1">{m.delivery_status}</div>
                  </div>
                ))}
              </div>

              {warning && (
                <div className="px-4 py-2 bg-amber-50 border-t border-amber-200 text-[11px] text-amber-800">
                  {warning}
                </div>
              )}

              <form onSubmit={handleSend} className="p-3 border-t border-slate-200 flex gap-2">
                <input
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  placeholder="Type a reply..."
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3.5 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium hover:bg-blue-700"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </>
          )}
        </div>

        {/* Right Column: Contact 360 Summary */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
          <h2 className="font-semibold text-sm text-slate-900">Contact Details</h2>
          {!selected ? (
            <p className="text-xs text-slate-500">No contact selected.</p>
          ) : (
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-500">Name:</span>{' '}
                <span className="font-medium text-slate-900">{selected.contact_name}</span>
              </div>
              <div>
                <span className="text-slate-500">Identifier:</span>{' '}
                <span className="font-medium text-slate-900">
                  {selected.contact_identifier || '—'}
                </span>
              </div>
              <div>
                <span className="text-slate-500">Priority:</span>{' '}
                <span className="capitalize font-medium">{selected.priority}</span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
