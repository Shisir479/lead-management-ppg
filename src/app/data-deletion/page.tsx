export default function DataDeletionPage() {
  return (
    <main className="min-h-screen bg-slate-50 py-12 px-4">
      <div className="max-w-3xl mx-auto bg-white rounded-2xl border border-slate-200 p-8 space-y-4 text-slate-700 text-sm leading-relaxed">
        <h1 className="text-2xl font-bold text-slate-900">User Data Deletion Instructions</h1>
        <p className="text-xs text-slate-500">Last updated: December 26, 2026</p>
        <p>
          If you have submitted your contact information via Facebook Lead Ads, Messenger,
          Instagram, WhatsApp, or our website forms and would like your data deleted from our CRM:
        </p>
        <ol className="list-decimal pl-5 space-y-1.5">
          <li>
            Send an email to{' '}
            <span className="font-medium text-slate-900">almamunshisir770@gmail.com</span> with
            the subject line <strong>&ldquo;Data Deletion Request&rdquo;</strong>.
          </li>
          <li>Include the phone number or email address you used when submitting the form.</li>
          <li>We will verify your request and permanently delete your record within 7 business days.</li>
        </ol>
      </div>
    </main>
  );
}
