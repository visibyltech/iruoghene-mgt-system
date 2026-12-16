import React, { useEffect, useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  XCircle,
  Printer,
  Download,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import {
  formatNaira,
  type Department,
  type ExpenseRecord,
  type FeeStructure,
  type FinancialTransaction,
  type SchoolSection,
  type SchoolSettings,
  type Student,
  type TermName,
  SCHOOL_LOGO_URL,
  SCHOOL_MOTTO,
  SCHOOL_NAME,
} from '../types/smis';
import { useAuth } from '../context/AuthContext';
import {
  callSecuredApi,
  createDocumentWithId,
  updateDocumentFields,
  upsertDocument,
} from '../services/smisData';

interface FinancePaystackViewProps {
  students: Student[];
  feeStructures: FeeStructure[];
  transactions: FinancialTransaction[];
  expenses: ExpenseRecord[];
  departments: Department[];
  settings: SchoolSettings | null;
  onRefresh: () => Promise<void>;
}

export const FinancePaystackView: React.FC<FinancePaystackViewProps> = ({
  students,
  feeStructures,
  transactions,
  expenses,
  departments,
  settings,
  onRefresh,
}) => {
  const { staffProfile, isSuperAdmin, logAudit } = useAuth();
  const [tab, setTab] = useState<'payments' | 'paystack' | 'fees' | 'expenses'>('payments');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [paystackConfigured, setPaystackConfigured] = useState<boolean | null>(null);
  const [receiptTx, setReceiptTx] = useState<FinancialTransaction | null>(null);

  // Payment / Transfer submission form
  const [payStudentId, setPayStudentId] = useState(students[0]?.id || '');
  const [payAmount, setPayAmount] = useState('50000');
  const [payChannel, setPayChannel] = useState<'bank_transfer' | 'cash' | 'paystack'>('bank_transfer');
  const [payReceiptRef, setPayReceiptRef] = useState('');
  const [verifyRefInput, setVerifyRefInput] = useState('');

  // Fee structure form
  const [feeSection, setFeeSection] = useState<SchoolSection>('primary');
  const [feeClassName, setFeeClassName] = useState('Primary 1 - 6');
  const [feeTerm, setFeeTerm] = useState<TermName>(settings?.activeTerm || 'First Term');
  const [feeTuition, setFeeTuition] = useState('110000');
  const [feeDev, setFeeDev] = useState('20000');
  const [feeExam, setFeeExam] = useState('7500');
  const [feeOther, setFeeOther] = useState('12500');

  // Expense form
  const [expTitle, setExpTitle] = useState('');
  const [expDept, setExpDept] = useState(departments[0]?.id || 'dept_inventory');
  const [expCat, setExpCat] = useState('Facilities & Utilities');
  const [expAmount, setExpAmount] = useState('');
  const [expVendor, setExpVendor] = useState('');

  useEffect(() => {
    callSecuredApi<{ paystack?: { configured?: boolean } }>('/api/integrations/status')
      .then((res) => {
        if (res.ok) setPaystackConfigured(Boolean(res.data.paystack?.configured));
      })
      .catch(() => setPaystackConfigured(false));
  }, []);

  const canApprove = isSuperAdmin || Boolean(staffProfile?.permissions?.approve);

  const verifiedRevenue = transactions
    .filter((t) => t.status === 'verified')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpenses = expenses
    .filter((e) => e.status === 'approved' || e.status === 'paid')
    .reduce((sum, e) => sum + e.amount, 0);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const stu = students.find((s) => s.id === payStudentId);
    const amount = Number(payAmount);
    if (!stu || amount <= 0) return;

    setBusy(true);
    setNotice(null);
    setErrorMsg(null);
    try {
      const ref =
        payReceiptRef.trim() ||
        `IDS-${payChannel === 'cash' ? 'CSH' : 'BNK'}-${Date.now().toString().slice(-6)}`;
      const duplicate = transactions.some(
        (t) => t.reference.toLowerCase() === ref.toLowerCase()
      );
      if (duplicate) {
        setErrorMsg(`Duplicate payment reference blocked: ${ref} already exists.`);
        return;
      }

      const id = `tx_${Date.now()}`;
      const isInstantCash = payChannel === 'cash' && canApprove;
      await createDocumentWithId('transactions', id, {
        reference: ref,
        studentId: stu.id,
        studentName: stu.fullName,
        className: stu.className,
        session: settings?.activeSession || '2026/2027',
        term: settings?.activeTerm || 'First Term',
        amount,
        discount: 0,
        channel: payChannel,
        receiptRef: payReceiptRef.trim() || ref,
        status: isInstantCash ? 'verified' : 'pending_verification',
        paystackVerified: false,
        verifiedByName: isInstantCash ? staffProfile?.fullName || 'Bursar' : '',
      });

      if (isInstantCash) {
        await updateDocumentFields('students', stu.id, {
          feePaid: (stu.feePaid || 0) + amount,
          lastModifiedBy: staffProfile?.fullName || 'Bursar',
        });
      }

      await logAudit(
        'RECORDED_FEE_PAYMENT',
        'transactions',
        id,
        `${stu.fullName} · ${formatNaira(amount)} via ${payChannel} (${ref})`
      );
      setPayReceiptRef('');
      setNotice(
        isInstantCash
          ? `Cash payment ${ref} verified and credited to ${stu.fullName}.`
          : `Payment ${ref} logged as pending verification.`
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTransaction = async (
    tx: FinancialTransaction,
    decision: 'verified' | 'rejected'
  ) => {
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (tx.status === 'verified' && decision === 'verified') {
        setErrorMsg('Duplicate verification prevented: transaction already verified.');
        return;
      }
      await updateDocumentFields('transactions', tx.id, {
        status: decision,
        verifiedByName: staffProfile?.fullName || 'Bursar',
      });
      if (decision === 'verified') {
        const stu = students.find((s) => s.id === tx.studentId);
        if (stu) {
          await updateDocumentFields('students', stu.id, {
            feePaid: (stu.feePaid || 0) + tx.amount,
            lastModifiedBy: staffProfile?.fullName || 'Bursar',
          });
        }
      }
      await logAudit(
        decision === 'verified' ? 'VERIFIED_PAYMENT' : 'REJECTED_PAYMENT',
        'transactions',
        tx.id,
        `${decision.toUpperCase()} ${tx.reference} (${formatNaira(tx.amount)}) for ${tx.studentName}`
      );
      setNotice(`Transaction ${tx.reference} marked as ${decision}.`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handlePaystackInitialize = async () => {
    const stu = students.find((s) => s.id === payStudentId);
    const amount = Number(payAmount);
    if (!stu || amount <= 0) return;

    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await callSecuredApi<{
        reference?: string;
        authorizationUrl?: string;
        error?: string;
      }>('/api/paystack/initialize', {
        method: 'POST',
        body: JSON.stringify({
          email: stu.parentEmail || 'bursary@iruogheneschool.edu.ng',
          amountNaira: amount,
          studentId: stu.id,
          studentName: stu.fullName,
          term: settings?.activeTerm || 'First Term',
          session: settings?.activeSession || '2026/2027',
        }),
      });

      if (!res.ok) {
        setErrorMsg(res.data.error || 'Paystack initialization unavailable.');
        return;
      }

      if (res.data.reference) {
        await createDocumentWithId('transactions', `tx_${Date.now()}`, {
          reference: res.data.reference,
          studentId: stu.id,
          studentName: stu.fullName,
          className: stu.className,
          session: settings?.activeSession || '2026/2027',
          term: settings?.activeTerm || 'First Term',
          amount,
          discount: 0,
          channel: 'paystack',
          receiptRef: res.data.authorizationUrl || res.data.reference,
          status: 'pending_verification',
          paystackVerified: false,
        });
        setVerifyRefInput(res.data.reference);
        setNotice(
          `Paystack checkout initialized (${res.data.reference}). Complete payment at Paystack and verify reference below.`
        );
        await onRefresh();
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePaystackVerify = async () => {
    if (!verifyRefInput.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const existingTx = transactions.find(
        (t) => t.reference.toLowerCase() === verifyRefInput.trim().toLowerCase()
      );
      if (existingTx?.paystackVerified) {
        setErrorMsg('Duplicate-payment guard: this Paystack reference has already been verified.');
        return;
      }

      const res = await callSecuredApi<{
        verified?: boolean;
        amountNaira?: number;
        error?: string;
      }>('/api/paystack/verify', {
        method: 'POST',
        body: JSON.stringify({
          reference: verifyRefInput.trim(),
          expectedAmountNaira: existingTx?.amount,
        }),
      });

      if (!res.ok || !res.data.verified) {
        setErrorMsg(res.data.error || 'Paystack verification failed.');
        return;
      }

      if (existingTx) {
        await updateDocumentFields('transactions', existingTx.id, {
          status: 'verified',
          paystackVerified: true,
          verifiedByName: `Paystack Server Verification (${staffProfile?.fullName || 'Bursar'})`,
        });
        const stu = students.find((s) => s.id === existingTx.studentId);
        if (stu) {
          await updateDocumentFields('students', stu.id, {
            feePaid: (stu.feePaid || 0) + (res.data.amountNaira || existingTx.amount),
            lastModifiedBy: staffProfile?.fullName || 'Paystack Verification',
          });
        }
      }
      await logAudit(
        'VERIFIED_PAYSTACK_TX',
        'transactions',
        verifyRefInput.trim(),
        `Server-verified Paystack reference ${verifyRefInput.trim()} (${formatNaira(res.data.amountNaira || 0)})`
      );
      setNotice(`Paystack payment ${verifyRefInput.trim()} verified on server.`);
      setVerifyRefInput('');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleSaveFeeStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const tuition = Number(feeTuition) || 0;
      const dev = Number(feeDev) || 0;
      const exam = Number(feeExam) || 0;
      const other = Number(feeOther) || 0;
      const totalFee = tuition + dev + exam + other;
      const id = `fee_${feeSection}_${feeTerm.replace(/\s+/g, '').toLowerCase()}_${Date.now().toString().slice(-4)}`;
      await upsertDocument('fee_structures', id, {
        session: settings?.activeSession || '2026/2027',
        term: feeTerm,
        section: feeSection,
        className: feeClassName.trim(),
        tuition,
        developmentLevy: dev,
        examFee: exam,
        otherCharges: other,
        totalFee,
      });
      await logAudit('SAVED_FEE_STRUCTURE', 'fee_structures', id, `${feeClassName} (${feeTerm}): ${formatNaira(totalFee)}`);
      setNotice(`Saved fee schedule for ${feeClassName} (${formatNaira(totalFee)}).`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expTitle.trim() || !expAmount) return;
    setBusy(true);
    try {
      const id = `exp_${Date.now()}`;
      await createDocumentWithId(
        'expenses',
        id,
        {
          title: expTitle.trim(),
          departmentId: expDept,
          category: expCat,
          amount: Number(expAmount) || 0,
          vendor: expVendor.trim() || 'School Vendor',
          expenseDate: new Date().toISOString().slice(0, 10),
          status: canApprove ? 'approved' : 'pending',
          recordedByUid: staffProfile?.uid || '',
        },
        false
      );
      await logAudit('RECORDED_EXPENSE', 'expenses', id, `${expTitle} — ${formatNaira(Number(expAmount))}`);
      setExpTitle('');
      setExpAmount('');
      setExpVendor('');
      setNotice('Expense recorded in institutional ledger.');
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const exportTransactionsCsv = () => {
    const headers = ['Reference', 'Student', 'Class', 'Session', 'Term', 'Channel', 'Amount (NGN)', 'Status'];
    const rows = transactions.map((t) => [
      t.reference,
      `"${t.studentName}"`,
      `"${t.className}"`,
      t.session,
      t.term,
      t.channel,
      t.amount,
      t.status,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iruoghene-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[#0D2112]">Finance, Bursary & Paystack</h1>
          <p className="text-xs text-[#4E6554] mt-1">
            Verified Revenue: <strong className="font-mono text-[#0B4217]">{formatNaira(verifiedRevenue)}</strong> ·
            Approved Expenses: <strong className="font-mono text-[#0D2112]">{formatNaira(totalExpenses)}</strong> ·
            Paystack Gateway: <strong>{paystackConfigured ? 'Configured (Live/Test Key)' : 'Awaiting PAYSTACK_SECRET_KEY'}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-[#EDF5EF] p-1">
            {[
              { id: 'payments', label: 'Payments & Receipts' },
              { id: 'paystack', label: 'Paystack Verification' },
              { id: 'fees', label: 'Fee Schedules' },
              { id: 'expenses', label: 'Expenses' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id as typeof tab)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  tab === t.id ? 'bg-white text-[#0B4217] shadow-xs' : 'text-[#4E6554]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={exportTransactionsCsv}
            className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-semibold text-[#0B4217] hover:bg-[#F6FAF7] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-[#118A27]/30 bg-[#EDF5EF] px-4 py-3 text-xs font-medium text-[#0B4217]">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {errorMsg}
        </div>
      )}

      {tab === 'payments' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleRecordPayment}
            className="lg:col-span-4 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4"
          >
            <h2 className="text-base font-semibold text-[#0D2112]">
              Record Fee Payment / Bank Transfer
            </h2>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Student</label>
              <select
                value={payStudentId}
                onChange={(e) => setPayStudentId(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.className})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Amount (₦)</label>
              <input
                type="number"
                required
                min={100}
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">Payment Channel</label>
              <select
                value={payChannel}
                onChange={(e) => setPayChannel(e.target.value as 'bank_transfer' | 'cash' | 'paystack')}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
              >
                <option value="bank_transfer">Bank Transfer (Needs Verification)</option>
                <option value="cash">Cash at Bursary</option>
                <option value="paystack">Paystack Online</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#4E6554] mb-1">
                Bank Teller / Reference Number
              </label>
              <input
                value={payReceiptRef}
                onChange={(e) => setPayReceiptRef(e.target.value)}
                placeholder="Optional — auto-generated if blank"
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
              />
            </div>
            <button
              type="submit"
              disabled={busy || students.length === 0}
              className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
            >
              Submit Payment Record
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-[#D8E6DC]">
              <h2 className="text-base font-semibold text-[#0D2112]">
                Transaction Ledger & Receipt Verification Queue
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Reference & Student</th>
                    <th className="px-4 py-3 font-semibold">Channel</th>
                    <th className="px-4 py-3 font-semibold text-right">Amount</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#D8E6DC]">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F6FAF7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0D2112]">{tx.studentName}</p>
                        <p className="font-mono text-[11px] text-[#4E6554]">{tx.reference}</p>
                      </td>
                      <td className="px-4 py-3 capitalize text-[#4E6554]">
                        {tx.channel.replace('_', ' ')}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums">
                        {formatNaira(tx.amount)}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        <span
                          className={
                            tx.status === 'verified'
                              ? 'text-[#118A27]'
                              : tx.status === 'pending_verification'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {tx.status === 'verified'
                            ? 'Verified'
                            : tx.status === 'pending_verification'
                              ? 'Pending'
                              : 'Rejected'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                        {tx.status === 'pending_verification' && canApprove && (
                          <>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVerifyTransaction(tx, 'verified')}
                              className="inline-flex items-center gap-1 rounded bg-[#118A27] px-2 py-1 text-[11px] font-semibold text-white cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>Verify</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleVerifyTransaction(tx, 'rejected')}
                              className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-[11px] font-semibold text-red-700 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              <span>Reject</span>
                            </button>
                          </>
                        )}
                        {tx.status === 'verified' && (
                          <button
                            type="button"
                            onClick={() => setReceiptTx(tx)}
                            className="inline-flex items-center gap-1 rounded border border-[#D8E6DC] px-2.5 py-1 text-[11px] font-semibold text-[#0B4217] cursor-pointer"
                          >
                            <Printer className="w-3 h-3" />
                            <span>Receipt</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'paystack' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#118A27]" />
              <h2 className="text-base font-semibold text-[#0D2112]">
                Server-Side Paystack Initialization
              </h2>
            </div>
            <p className="text-xs text-[#4E6554]">
              Generates an authenticated Paystack NGN checkout link via <span className="font-mono">/api/paystack/initialize</span> using server-side <span className="font-mono">PAYSTACK_SECRET_KEY</span>.
            </p>
            <div className="space-y-3">
              <select
                value={payStudentId}
                onChange={(e) => setPayStudentId(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>{s.fullName} ({s.parentEmail || 'No parent email'})</option>
                ))}
              </select>
              <input
                type="number"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
                placeholder="Amount in Naira"
              />
              <button
                type="button"
                disabled={busy || students.length === 0}
                onClick={handlePaystackInitialize}
                className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer"
              >
                Initialize Paystack Checkout
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#118A27]" />
              <h2 className="text-base font-semibold text-[#0D2112]">
                Verify Paystack Reference & Signed Webhook
              </h2>
            </div>
            <p className="text-xs text-[#4E6554]">
              Verifies transactions directly against Paystack API with duplicate-payment protection. Webhook endpoint: <span className="font-mono">/api/paystack/webhook</span> (HMAC-SHA512 verified).
            </p>
            <div className="flex gap-2">
              <input
                value={verifyRefInput}
                onChange={(e) => setVerifyRefInput(e.target.value)}
                placeholder="Enter Paystack reference (e.g. IDS-PSK-...)"
                className="flex-1 rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                disabled={busy}
                onClick={handlePaystackVerify}
                className="rounded-lg bg-[#118A27] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B4217] cursor-pointer whitespace-nowrap"
              >
                Verify on Server
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'fees' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleSaveFeeStructure}
            className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3"
          >
            <h2 className="text-base font-semibold text-[#0D2112]">Configure Term Fee Schedule</h2>
            <div className="grid gap-3 grid-cols-2">
              <select value={feeSection} onChange={(e) => setFeeSection(e.target.value as SchoolSection)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                <option value="nursery">Nursery</option>
                <option value="primary">Primary</option>
                <option value="secondary">Secondary</option>
              </select>
              <select value={feeTerm} onChange={(e) => setFeeTerm(e.target.value as TermName)} className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
                <option value="First Term">First Term</option>
                <option value="Second Term">Second Term</option>
                <option value="Third Term">Third Term</option>
              </select>
            </div>
            <input required value={feeClassName} onChange={(e) => setFeeClassName(e.target.value)} placeholder="Class Group (e.g. JSS 1 - 3)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <div className="grid gap-3 grid-cols-2">
              <input type="number" value={feeTuition} onChange={(e) => setFeeTuition(e.target.value)} placeholder="Tuition (₦)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
              <input type="number" value={feeDev} onChange={(e) => setFeeDev(e.target.value)} placeholder="Dev Levy (₦)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
              <input type="number" value={feeExam} onChange={(e) => setFeeExam(e.target.value)} placeholder="Exam Fee (₦)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
              <input type="number" value={feeOther} onChange={(e) => setFeeOther(e.target.value)} placeholder="Other Charges (₦)" className="rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            </div>
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer">
              Save Fee Structure
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Active Fee Schedules</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {feeStructures.map((f) => (
                <div key={f.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{f.className} ({f.section.toUpperCase()})</p>
                    <p className="text-[#4E6554]">{f.session} · {f.term}</p>
                  </div>
                  <span className="font-mono font-bold text-[#0B4217] tabular-nums">
                    {formatNaira(f.totalFee)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="grid gap-6 lg:grid-cols-12">
          <form onSubmit={handleAddExpense} className="lg:col-span-5 rounded-xl border border-[#D8E6DC] bg-white p-6 space-y-3">
            <h2 className="text-base font-semibold text-[#0D2112] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#118A27]" />
              <span>Record Institutional Expense</span>
            </h2>
            <input required value={expTitle} onChange={(e) => setExpTitle(e.target.value)} placeholder="Expense Description" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <select value={expDept} onChange={(e) => setExpDept(e.target.value)} className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs bg-white">
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <input value={expCat} onChange={(e) => setExpCat(e.target.value)} placeholder="Category" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <input required type="number" value={expAmount} onChange={(e) => setExpAmount(e.target.value)} placeholder="Amount (₦)" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs font-mono" />
            <input value={expVendor} onChange={(e) => setExpVendor(e.target.value)} placeholder="Vendor / Payee" className="w-full rounded-lg border border-[#D8E6DC] px-3 py-2 text-xs" />
            <button type="submit" disabled={busy} className="w-full rounded-lg bg-[#0B4217] py-2.5 text-xs font-semibold text-white hover:bg-[#118A27] cursor-pointer">
              Record Expense
            </button>
          </form>

          <div className="lg:col-span-7 rounded-xl border border-[#D8E6DC] bg-white p-6">
            <h2 className="text-base font-semibold text-[#0D2112] mb-4">Expense History</h2>
            <div className="divide-y divide-[#D8E6DC]">
              {expenses.map((ex) => (
                <div key={ex.id} className="py-3 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-semibold text-[#0D2112]">{ex.title}</p>
                    <p className="text-[#4E6554]">{ex.vendor} · {ex.expenseDate} · {ex.status}</p>
                  </div>
                  <span className="font-mono font-bold text-[#0D2112] tabular-nums">{formatNaira(ex.amount)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Printable Official Fee Receipt Modal */}
      {receiptTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D8E6DC] bg-white p-6 space-y-4">
            <div className="flex items-center gap-3 border-b border-[#D8E6DC] pb-3">
              <img src={SCHOOL_LOGO_URL} alt={SCHOOL_NAME} className="h-12 w-12 rounded-full object-contain border border-[#D8E6DC]" />
              <div>
                <h3 className="text-sm font-bold text-[#0B4217]">{SCHOOL_NAME}</h3>
                <p className="text-[11px] font-semibold text-[#118A27]">{SCHOOL_MOTTO}</p>
                <p className="text-[11px] text-[#4E6554]">Official Fee Payment Receipt</p>
              </div>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-[#4E6554]">Receipt Reference:</span><span className="font-mono font-semibold">{receiptTx.reference}</span></div>
              <div className="flex justify-between"><span className="text-[#4E6554]">Student:</span><span className="font-semibold">{receiptTx.studentName}</span></div>
              <div className="flex justify-between"><span className="text-[#4E6554]">Class / Term:</span><span>{receiptTx.className} · {receiptTx.term}</span></div>
              <div className="flex justify-between"><span className="text-[#4E6554]">Channel:</span><span className="capitalize">{receiptTx.channel.replace('_', ' ')}</span></div>
              <div className="flex justify-between border-t border-[#D8E6DC] pt-2 text-sm font-bold text-[#0B4217]">
                <span>Amount Verified:</span>
                <span className="font-mono tabular-nums">{formatNaira(receiptTx.amount)}</span>
              </div>
            </div>
            <div className="flex gap-2 pt-2 no-print">
              <button type="button" onClick={() => window.print()} className="flex-1 rounded-lg bg-[#0B4217] py-2 text-xs font-semibold text-white cursor-pointer">
                Print Receipt
              </button>
              <button type="button" onClick={() => setReceiptTx(null)} className="rounded-lg border border-[#D8E6DC] px-4 py-2 text-xs font-semibold text-[#4E6554] cursor-pointer">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
