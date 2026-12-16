import React, { useEffect, useState } from 'react';
import { MessageSquare, Send, RefreshCw, AlertTriangle } from 'lucide-react';
import type { SchoolClass, SchoolSection, SchoolSettings, SmsLogRecord, Student } from '../types/smis';
import { formatNaira } from '../types/smis';
import { useAuth } from '../context/AuthContext';
import { callSecuredApi, createDocumentWithId } from '../services/smisData';

interface SmsNotificationsViewProps {
  students: Student[];
  classes: SchoolClass[];
  smsLogs: SmsLogRecord[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const SmsNotificationsView: React.FC<SmsNotificationsViewProps> = ({
  students,
  classes,
  smsLogs,
  settings,
  onRefresh,
}) => {
  const { staffProfile, logAudit } = useAuth();
  const [targetType, setTargetType] = useState<'individual' | 'class' | 'section' | 'fee_overdue'>('individual');
  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id || '');
  const [selectedClassId, setSelectedClassId] = useState(classes[0]?.id || '');
  const [selectedSection, setSelectedSection] = useState<SchoolSection>('primary');
  const [eventType, setEventType] = useState<SmsLogRecord['eventType']>('announcement');
  const [messageText, setMessageText] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [gatewayState, setGatewayState] = useState<{
    configured: boolean;
    provider: string;
    balance: string | number | null;
    message?: string;
  } | null>(null);

  const loadBalance = async () => {
    const res = await callSecuredApi<{
      configured: boolean;
      provider: string;
      balance: string | number | null;
      message?: string;
    }>('/api/sms/balance');
    if (res.ok || res.data) {
      setGatewayState(res.data);
    }
  };

  useEffect(() => {
    loadBalance();
  }, []);

  const totalCost = smsLogs.reduce((sum, l) => sum + (l.costNaira || 0), 0);

  const handleDispatchSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!messageText.trim()) return;

    let recipients: Student[] = [];
    if (targetType === 'individual') {
      const s = students.find((stu) => stu.id === selectedStudentId);
      if (s) recipients = [s];
    } else if (targetType === 'class') {
      recipients = students.filter((s) => s.classId === selectedClassId && s.status === 'active');
    } else if (targetType === 'section') {
      recipients = students.filter((s) => s.section === selectedSection && s.status === 'active');
    } else if (targetType === 'fee_overdue') {
      recipients = students.filter((s) => {
        const net = Math.max(0, (s.feeBilled || 0) - (s.scholarshipDiscount || 0));
        return net - (s.feePaid || 0) > 0 && s.status === 'active';
      });
    }

    if (recipients.length === 0) {
      setNotice('No eligible student parent contacts found for the selected audience.');
      return;
    }

    setBusy(true);
    setNotice(null);
    let sentCount = 0;
    let unconfiguredCount = 0;
    let blockedCount = 0;

    try {
      const todayKey = new Date().toISOString().slice(0, 10);
      for (const stu of recipients) {
        if (!stu.parentPhone) continue;
        const personalized = messageText
          .replace(/\{student\}/gi, stu.fullName)
          .replace(/\{class\}/gi, stu.className);
        const dedupKey = `${eventType}_${todayKey}_${stu.id}_${personalized.slice(0, 20)}`;

        const res = await callSecuredApi<{
          configured?: boolean;
          provider?: string;
          costNaira?: number;
          duplicateBlocked?: boolean;
        }>('/api/sms/send', {
          method: 'POST',
          body: JSON.stringify({
            to: stu.parentPhone,
            message: personalized,
            dedupKey,
          }),
        });

        if (res.status === 409) {
          blockedCount++;
          continue;
        }
        if (res.ok) sentCount++;
        else unconfiguredCount++;

        await createDocumentWithId(
          'sms_logs',
          `sms_${Date.now()}_${stu.id.slice(0, 5)}`,
          {
            recipientPhone: stu.parentPhone,
            recipientName: stu.parentName,
            studentId: stu.id,
            eventType,
            message: personalized.slice(0, 480),
            provider: res.data.provider || settings?.smsProvider || 'termii',
            status: res.ok ? 'sent' : 'unconfigured',
            costNaira: res.data.costNaira || 0,
            dedupKey: dedupKey.slice(0, 120),
            sentByUid: staffProfile?.uid || '',
          },
          false
        );
      }

      await logAudit(
        'DISPATCHED_PARENT_SMS',
        'sms_logs',
        targetType,
        `Processed ${recipients.length} recipients: ${sentCount} sent, ${unconfiguredCount} unconfigured, ${blockedCount} duplicate-blocked`
      );
      setNotice(
        `Processed ${recipients.length} parent recipients: ${sentCount} sent via gateway, ${unconfiguredCount} logged as unconfigured (awaiting SMS_API_KEY), ${blockedCount} duplicate-blocked.`
      );
      setMessageText('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0D2112]">
            Parent SMS Notification Console (Nigeria)
          </h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Parents receive automated & bulk SMS alerts without needing accounts in this management app
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="rounded-lg border border-[#D8E6DC] bg-[#F6FAF7] px-3 py-2">
            <span className="text-[#4E6554]">Provider: </span>
            <strong className="uppercase text-[#0B4217]">{gatewayState?.provider || settings?.smsProvider || 'Termii'}</strong>
            <span className="mx-2 text-[#D8E6DC]">|</span>
            <span className="text-[#4E6554]">Balance: </span>
            <strong className="font-mono text-[#0D2112]">
              {gatewayState?.configured
                ? gatewayState.balance !== null
                  ? formatNaira(Number(gatewayState.balance))
                  : 'Connected'
                : 'SMS_API_KEY Unconfigured'}
            </strong>
          </div>
          <button
            type="button"
            onClick={loadBalance}
            className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] px-3 py-2 font-semibold text-[#0B4217] hover:bg-[#F6FAF7] cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Balance</span>
          </button>
        </div>
      </div>

      {gatewayState && !gatewayState.configured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>Server SMS Credentials Required for Live Dispatch:</strong> Configure <span className="font-mono">SMS_PROVIDER</span>, <span className="font-mono">SMS_API_KEY</span>, and <span className="font-mono">SMS_SENDER_ID</span> in server environment secrets. Dispatches will never be faked when credentials are absent.
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217]">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        <form onSubmit={handleDispatchSms} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#118A27]" />
            <h2 className="text-base font-semibold text-[#0D2112]">Compose Parent SMS</h2>
          </div>

          <div className="grid gap-3 grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Audience Scope</label>
              <select
                value={targetType}
                onChange={(e) => setTargetType(e.target.value as typeof targetType)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
              >
                <option value="individual">Individual Parent</option>
                <option value="class">Selected Class</option>
                <option value="section">Entire Section</option>
                <option value="fee_overdue">Outstanding Fee Debtors</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Event Category</label>
              <select
                value={eventType}
                onChange={(e) => setEventType(e.target.value as SmsLogRecord['eventType'])}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
              >
                <option value="announcement">Announcement / Circular</option>
                <option value="fee_due">School Fees Due</option>
                <option value="attendance">Attendance Alert</option>
                <option value="results_published">Results Published</option>
                <option value="custom">Custom Notice</option>
              </select>
            </div>
          </div>

          {targetType === 'individual' && (
            <select value={selectedStudentId} onChange={(e) => setSelectedStudentId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {students.map((s) => (
                <option key={s.id} value={s.id}>{s.fullName} — {s.parentName} ({s.parentPhone})</option>
              ))}
            </select>
          )}
          {targetType === 'class' && (
            <select value={selectedClassId} onChange={(e) => setSelectedClassId(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name} {c.arm}</option>
              ))}
            </select>
          )}
          {targetType === 'section' && (
            <select value={selectedSection} onChange={(e) => setSelectedSection(e.target.value as SchoolSection)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              <option value="nursery">All Nursery Parents</option>
              <option value="primary">All Primary Parents</option>
              <option value="secondary">All Secondary Parents</option>
            </select>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4E6554] mb-1">
              Message (supports {'{student}'} and {'{class}'} placeholders)
            </label>
            <textarea
              required
              rows={4}
              maxLength={480}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Dear Parent, Iruoghene Demonstration School notifies you that..."
              className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs"
            />
            <p className="mt-1 text-[11px] text-[#4E6554] font-mono tabular-nums">
              {messageText.length}/480 characters · Duplicate guard active (15 min window)
            </p>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full flex items-center justify-center gap-2 rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Dispatch SMS Notification</span>
          </button>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
          <div className="px-6 py-4 border-b border-[#D8E6DC] flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#0D2112]">
              Delivery Reports & Cost Tracking
            </h2>
            <span className="text-xs font-mono font-semibold text-[#0B4217] tabular-nums">
              Total Spend: {formatNaira(totalCost)}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Recipient</th>
                  <th className="px-4 py-3 font-semibold">Event & Message</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#D8E6DC]">
                {smsLogs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#4E6554]">
                      No SMS notifications logged yet.
                    </td>
                  </tr>
                ) : (
                  smsLogs.slice(0, 25).map((log) => (
                    <tr key={log.id} className="hover:bg-[#F6FAF7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D2112]">{log.recipientName}</p>
                        <p className="font-mono text-[11px] text-[#4E6554]">{log.recipientPhone}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium capitalize text-[#0B4217]">{log.eventType.replace('_', ' ')}</p>
                        <p className="text-[#4E6554] line-clamp-2">{log.message}</p>
                      </td>
                      <td className="px-4 py-3 font-semibold capitalize">
                        <span className={log.status === 'sent' || log.status === 'delivered' ? 'text-[#118A27]' : 'text-amber-700'}>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {formatNaira(log.costNaira)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
