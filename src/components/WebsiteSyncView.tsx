import React, { useEffect, useState } from 'react';
import { Globe, Link2, ShieldCheck, Users } from 'lucide-react';
import type {
  AnnouncementItem,
  Assessment,
  CalendarEvent,
  DisciplineRecord,
  HomeworkItem,
  ParentPortalAccount,
  SchoolSettings,
  Student,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { callSecuredApi, upsertDocument } from '../services/smisData';

interface WebsiteSyncViewProps {
  parents: ParentPortalAccount[];
  students: Student[];
  assessments: Assessment[];
  announcements: AnnouncementItem[];
  calendarEvents: CalendarEvent[];
  homework: HomeworkItem[];
  discipline: DisciplineRecord[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const WebsiteSyncView: React.FC<WebsiteSyncViewProps> = ({
  parents,
  students,
  assessments,
  announcements,
  calendarEvents,
  homework,
  discipline,
  settings,
  onRefresh,
}) => {
  const { logAudit } = useAuth();
  const [parentUid, setParentUid] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [selectedChildren, setSelectedChildren] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [bridgeStatus, setBridgeStatus] = useState<{
    apiKeyConfigured?: boolean;
    websiteUrl?: string;
    firebaseProjectId?: string;
  } | null>(null);

  useEffect(() => {
    callSecuredApi<{
      publicWebsite?: {
        apiKeyConfigured?: boolean;
        websiteUrl?: string;
        firebaseProjectId?: string;
      };
    }>('/api/integrations/status')
      .then((res) => {
        if (res.ok && res.data.publicWebsite) {
          setBridgeStatus(res.data.publicWebsite);
        }
      })
      .catch(() => {});
  }, []);

  const handleLinkParentAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parentName.trim() || !parentEmail.trim()) return;
    setBusy(true);
    try {
      const docId =
        parentUid.trim().replace(/[^a-zA-Z0-9_-]/g, '') ||
        `par_${Date.now()}`;
      await upsertDocument('parent_portal_accounts', docId, {
        parentUid: parentUid.trim() || docId,
        parentName: parentName.trim(),
        parentEmail: parentEmail.trim().toLowerCase(),
        parentPhone: parentPhone.trim(),
        linkedStudentIds: selectedChildren,
        portalStatus: 'active',
      });
      await logAudit(
        'LINKED_PARENT_PORTAL',
        'parent_portal_accounts',
        docId,
        `Linked ${parentName} (${parentEmail}) to ${selectedChildren.length} children`
      );
      setParentUid('');
      setParentName('');
      setParentEmail('');
      setParentPhone('');
      setSelectedChildren([]);
      setNotice('Parent portal linkage saved to shared Firestore database.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const publishedResultsCount = assessments.filter((a) => a.status === 'published').length;
  const publishedAnnouncementsCount = announcements.filter((a) => a.publishedToWebsite).length;
  const publishedEventsCount = calendarEvents.filter((e) => e.publishedToWebsite).length;
  const publishedHomeworkCount = homework.filter((h) => h.publishedToWebsite).length;
  const authorisedWelfareCount = discipline.filter(
    (d) => d.status === 'authorised' && d.parentVisible
  ).length;

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <Globe className="w-5 h-5 text-[#118A27]" />
          <div>
            <h1 className="text-xl font-bold text-[#0D2112]">
              Public Website & Parent Portal Synchronisation
            </h1>
            <p className="text-xs text-[#4E6554] mt-0.5">
              Connects this private SMIS to {bridgeStatus?.websiteUrl || settings?.publicWebsiteUrl || 'the official public school website'} via shared database & authenticated APIs
            </p>
          </div>
        </div>
        <span className="text-xs font-mono text-[#0B4217]">
          Project: {bridgeStatus?.firebaseProjectId || 'Synced'} · Bridge API: {bridgeStatus?.apiKeyConfigured ? 'Key Configured' : 'Set PUBLIC_WEBSITE_API_KEY'}
        </span>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217]">
          {notice}
        </div>
      )}

      {/* Published-Only Visibility Audit */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {[
          { label: 'Published Results', count: publishedResultsCount },
          { label: 'Website Circulars', count: publishedAnnouncementsCount },
          { label: 'Public Calendar Events', count: publishedEventsCount },
          { label: 'Parent Homework Feed', count: publishedHomeworkCount },
          { label: 'Authorised Conduct Logs', count: authorisedWelfareCount },
        ].map((stat) => (
          <div key={stat.label} className="rounded-xl border border-[#D8E6DC] bg-white p-4">
            <p className="text-xs text-[#4E6554]">{stat.label}</p>
            <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0B4217]">
              {stat.count}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleLinkParentAccount} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-[#118A27]" />
            <h2 className="text-base font-semibold text-[#0D2112]">
              Link Multi-Child Parent Portal Account
            </h2>
          </div>
          <p className="text-xs text-[#4E6554]">
            Allows a parent signing into the public website to view all linked children in one account without accessing any other family's records.
          </p>
          <input value={parentUid} onChange={(e) => setParentUid(e.target.value)} placeholder="Parent Firebase Auth UID (from public site)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
          <input required value={parentName} onChange={(e) => setParentName(e.target.value)} placeholder="Parent Full Name" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
          <input required type="email" value={parentEmail} onChange={(e) => setParentEmail(e.target.value)} placeholder="Parent Email" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
          <input required value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} placeholder="Parent Phone" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />

          <div>
            <p className="text-xs font-medium text-[#4E6554] mb-1.5">Select Linked Children:</p>
            <div className="max-h-40 overflow-y-auto space-y-1 border border-[#D8E6DC] rounded-lg p-2">
              {students.map((s) => {
                const checked = selectedChildren.includes(s.id);
                return (
                  <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer py-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedChildren(
                          checked
                            ? selectedChildren.filter((id) => id !== s.id)
                            : [...selectedChildren, s.id]
                        )
                      }
                      className="accent-[#118A27]"
                    />
                    <span>{s.fullName} ({s.studentIdNumber})</span>
                  </label>
                );
              })}
            </div>
          </div>

          <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer">
            Save Parent Portal Linkage
          </button>
        </form>

        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-[#D8E6DC] bg-white p-6">
            <div className="flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-[#118A27]" />
              <h2 className="text-base font-semibold text-[#0D2112]">
                Linked Public Website Parent Accounts ({parents.length})
              </h2>
            </div>
            {parents.length === 0 ? (
              <p className="text-xs text-[#4E6554]">No parent portal accounts linked yet.</p>
            ) : (
              <div className="divide-y divide-[#D8E6DC]">
                {parents.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#0D2112]">{p.parentName}</p>
                      <p className="font-mono text-[11px] text-[#4E6554]">{p.parentEmail} · {p.parentPhone}</p>
                    </div>
                    <span className="font-mono font-semibold text-[#118A27]">
                      {p.linkedStudentIds?.length || 0} linked children
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-2 text-xs">
            <div className="flex items-center gap-2 text-[#0B4217] font-semibold">
              <ShieldCheck className="w-4 h-4 text-[#118A27]" />
              <span>Authenticated Public Website Integration Endpoints</span>
            </div>
            <p className="text-[#4E6554]">
              Your existing public website connects securely without touching this staff application:
            </p>
            <ul className="space-y-1.5 font-mono text-[11px] text-[#0D2112] bg-[#F6FAF7] p-3 rounded-lg border border-[#D8E6DC]">
              <li>GET /api/public-website/health (Header: X-Website-API-Key)</li>
              <li>POST /api/public-website/paystack/initialize (Parent Paystack Checkout)</li>
              <li>POST /api/paystack/webhook (Signed x-paystack-signature verification)</li>
              <li>Firestore Rules: parent_portal_accounts/{'{parentUid}'} enforces published-only child reads</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
