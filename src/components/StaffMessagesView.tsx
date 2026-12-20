import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, getDocs, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../context/AuthContext';
import type { StaffProfile } from '../types/smis';

interface Props { staffList: StaffProfile[]; isSuperAdmin: boolean; onRefresh: () => Promise<void>; }

export const StaffMessagesView: React.FC<Props> = ({ staffList, isSuperAdmin, onRefresh }) => {
  const { user, staffProfile } = useAuth();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<StaffProfile | null>(null);
  const [body, setBody] = useState('');
  const [bulk, setBulk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [inbox, setInbox] = useState<any[]>([]);
  useEffect(() => { if (isSuperAdmin || !user) return; void getDocs(collection(db, 'staff_messages')).then(snap => setInbox(snap.docs.map(d => ({ id: d.id, ...d.data() })).filter(m => m.active !== false && (m.audience === 'all_staff' || m.targetUid === user.uid)))).catch(e => setFeedback('Inbox could not load. Check Firestore permissions: ' + (e instanceof Error ? e.message : String(e)))); }, [isSuperAdmin, user]);
  const staff = useMemo(() => staffList.filter(s => s.status === 'active' && s.role !== 'super_admin' && [s.fullName,s.email,s.staffNumber,s.role].some(v => (v || '').toLowerCase().includes(search.toLowerCase()))), [staffList,search]);

  const send = async () => {
    if (!isSuperAdmin || !user || !staffProfile || !body.trim() || (!bulk && !selected)) return;
    setBusy(true); setFeedback('');
    try {
      await addDoc(collection(db,'staff_messages'), {
        title: bulk ? 'Message from Super Admin' : 'Direct message from Super Admin',
        body: body.trim(), authorUid: user.uid, authorName: staffProfile.fullName,
        audience: bulk ? 'all_staff' : 'individual', targetUid: bulk ? null : selected?.uid,
        targetStaffNumber: bulk ? null : selected?.staffNumber,
        createdAt: serverTimestamp(), active: true,
      });
      setBody(''); setFeedback(bulk ? 'Bulk message sent to all active staff.' : 'Message sent to ' + selected?.fullName + '.');
      await onRefresh();
    } catch (e) { setFeedback('Message failed to send: ' + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); }
  };

  if (!isSuperAdmin) return <div className="space-y-4"><header className="rounded-xl border bg-white p-5"><h1 className="text-xl font-bold text-[#0B4217]">Staff Messages</h1><p className="mt-2 text-sm text-gray-600">Your inbox for direct messages and school-wide announcements from the Super Admin.</p></header><section className="rounded-xl border bg-white p-5 space-y-3">{inbox.length === 0 ? <p className="text-sm text-gray-500">No messages in your inbox yet.</p> : inbox.map(m => <article key={m.id} className="rounded-lg border p-4"><p className="font-semibold text-[#0B4217]">{m.title || 'Staff message'}</p><p className="text-xs text-gray-500">From {m.authorName || 'Super Admin'} · {m.audience === 'all_staff' ? 'School-wide announcement' : 'Direct message'}</p><p className="mt-2 whitespace-pre-wrap text-sm">{m.body}</p></article>)}</section></div>;

  return <div className="space-y-5">
    <header className="rounded-xl border border-[#D8E6DC] bg-white p-5"><h1 className="text-xl font-bold text-[#0B4217]">Staff Messages</h1><p className="mt-1 text-sm text-[#4E6554]">Choose a staff member for a private message or send one announcement to all active teachers and staff.</p>{feedback && <p role="status" className="mt-3 rounded-lg bg-[#EDF5EF] p-3 text-sm text-[#0B4217]">{feedback}</p>}</header>
    <section className="rounded-xl border bg-white p-5 space-y-3">
      <div className="flex flex-wrap gap-2"><button onClick={()=>{setBulk(false);setSelected(null);}} className={`rounded-lg px-4 py-2 text-sm ${!bulk?'bg-[#0B4217] text-white':'border'}`}>Individual message</button><button onClick={()=>{setBulk(true);setSelected(null);}} className={`rounded-lg px-4 py-2 text-sm ${bulk?'bg-[#0B4217] text-white':'border'}`}>Bulk message to all staff</button></div>
      {!bulk && <><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search teacher/staff by name, email, ID or role" className="w-full rounded-lg border p-3 text-sm"/><div className="grid gap-2 sm:grid-cols-2">{staff.map(s=><button key={s.uid} onClick={()=>setSelected(s)} className={`rounded-lg border p-3 text-left ${selected?.uid===s.uid?'border-[#118A27] bg-[#EDF5EF]':''}`}><p className="font-semibold text-sm">{s.fullName}</p><p className="text-xs text-gray-500">{s.role.replace('_',' ')} · {s.staffNumber}</p><p className="text-xs text-gray-500">{s.email}</p></button>)}</div>{selected && <p className="text-sm font-medium text-[#0B4217]">Recipient: {selected.fullName}</p>}</>}
      {bulk && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">This announcement will be delivered to all active teacher and staff inboxes.</p>}
      <textarea rows={5} value={body} onChange={e=>setBody(e.target.value)} placeholder={bulk?'Write a school-wide staff announcement...':'Write your message to the selected staff member...'} className="w-full rounded-lg border p-3 text-sm"/>
      <button disabled={busy || !body.trim() || (!bulk && !selected)} onClick={()=>void send()} className="rounded-lg bg-[#0B4217] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50">{busy?'Sending...':bulk?'Send bulk message':'Send direct message'}</button>
    </section>
    <section className="rounded-xl border bg-white p-5"><h2 className="font-bold text-[#0B4217]">Active teachers and staff</h2><p className="mt-1 text-sm text-gray-500">{staff.length} active staff listed. Profile creation and sign-in invitation links are managed in Departments & RBAC.</p></section>
  </div>;
};
