import React, { useState } from 'react';
import { History, Download, Search } from 'lucide-react';
import type { AuditLogItem } from '../types/smis';

export const AuditLogsView: React.FC<{ logs: AuditLogItem[] }> = ({ logs }) => {
  const [search, setSearch] = useState('');

  const filtered = logs.filter(
    (l) =>
      l.actorName.toLowerCase().includes(search.toLowerCase()) ||
      l.action.toLowerCase().includes(search.toLowerCase()) ||
      l.details.toLowerCase().includes(search.toLowerCase()) ||
      l.targetCollection.toLowerCase().includes(search.toLowerCase())
  );

  const exportCsv = () => {
    const headers = ['Actor Name', 'Actor Email', 'Action', 'Collection', 'Record ID', 'Details'];
    const rows = filtered.map((l) => [
      l.actorName,
      l.actorEmail,
      l.action,
      l.targetCollection,
      l.targetId,
      `"${(l.details || '').replace(/"/g, '""')}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `iruoghene-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 animate-settle">
      <div className="rounded-xl border border-[#D8E6DC] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <History className="w-5 h-5 text-[#118A27]" />
          <div>
            <h1 className="text-xl font-bold text-[#0D2112]">Institutional Audit Trail</h1>
            <p className="text-xs text-[#4E6554]">
              Append-only record of Super Admin, bursary, admissions, attendance, and examination actions.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#4E6554] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter actor or action..."
              className="rounded-lg border border-[#D8E6DC] pl-8 pr-3 py-1.5 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={exportCsv}
            className="flex items-center gap-1.5 rounded-lg border border-[#D8E6DC] px-3 py-1.5 text-xs font-semibold text-[#0B4217] hover:bg-[#F6FAF7] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl border border-[#D8E6DC] bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6FAF7] border-b border-[#D8E6DC] text-[#4E6554]">
              <tr>
                <th className="px-4 py-3 font-semibold">Actor</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Target</th>
                <th className="px-4 py-3 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#D8E6DC]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-[#4E6554]">
                    No audit log entries match your filter.
                  </td>
                </tr>
              ) : (
                filtered.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F6FAF7]">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#0D2112]">{log.actorName}</p>
                      <p className="font-mono text-[11px] text-[#4E6554]">{log.actorEmail}</p>
                    </td>
                    <td className="px-4 py-3 font-mono font-medium text-[#0B4217]">
                      {log.action}
                    </td>
                    <td className="px-4 py-3 font-mono text-[#4E6554]">
                      {log.targetCollection}/{log.targetId}
                    </td>
                    <td className="px-4 py-3 text-[#0D2112]">{log.details}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
