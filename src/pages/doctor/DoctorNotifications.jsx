import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck, Info } from 'lucide-react';
import { clinicApi } from '../../services/apiClient';
import EmptyState from '../../components/ui/EmptyState';

export default function DoctorNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    clinicApi
      .getDoctorNotifications()
      .then((res) => setNotifications(res.notifications || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleMarkRead = async () => {
    await clinicApi.markDoctorNotificationsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  };

  return (
    <div className="space-y-5 animate-fadeIn">
      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#CCFBF1]/70 text-[#0D9488] flex items-center justify-center">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-base sm:text-lg font-bold text-[#172B3A]">
              Notifications &amp; Schedule Alerts
            </h2>
            <p className="text-xs text-[#64748B]">
              New bookings, cancellations, reschedules, Admin schedule approvals, and clinic notices.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleMarkRead}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2E8F0] bg-white hover:bg-[#F7FAFA] text-xs font-semibold text-[#0D9488]"
        >
          <CheckCheck className="w-4 h-4" />
          Mark All Read
        </button>
      </div>

      <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-900 flex items-center gap-2">
        <Info className="w-4 h-4 shrink-0 text-sky-700" />
        <span>
          All appointment assignment alerts and approved schedule notifications are logged directly in the clinic database and synced with your Doctor Portal.
        </span>
      </div>

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#64748B]">Loading notifications...</div>
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            description="New appointment assignments and schedule decisions will appear here."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`p-5 ${n.unread ? 'bg-[#CCFBF1]/15' : 'bg-white'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
                    {n.unread && <span className="w-2 h-2 rounded-full bg-[#0D9488]" />}
                    {n.title}
                  </p>
                  <span className="text-[11px] text-[#64748B]">{n.time}</span>
                </div>
                <p className="text-xs text-[#64748B] mt-1 leading-relaxed">{n.detail}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
