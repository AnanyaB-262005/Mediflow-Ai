import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, CheckCheck, Info, Mail } from 'lucide-react';
import { clinicApi } from '../../services/apiClient';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [emailInfo, setEmailInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = () => {
    setLoading(true);
    clinicApi
      .getPatientDashboard()
      .then((res) => {
        setNotifications(res.notifications || []);
        setEmailInfo(res.emailNotificationInfo || null);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const handleMarkRead = async () => {
    await clinicApi.markPatientNotificationsRead();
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
              Notifications &amp; Reminders
            </h2>
            <p className="text-xs text-[#64748B]">
              Booking confirmations, reschedules, cancellations, and clinic announcements.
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

      <div className="rounded-xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs text-sky-900 flex items-start gap-2.5">
        <Info className="w-4 h-4 shrink-0 text-sky-700 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">
            In-App &amp; Email Notification Center
          </p>
          <p>
            Appointment confirmations, updates, cancellations, and 24-hour / 2-hour IST reminders are sent to your registered email address:{' '}
            <span className="font-semibold">
              {emailInfo?.registeredEmail || 'Not set'}
            </span>
            .{' '}
            {emailInfo && !emailInfo.smtpConfigured && (
              <span className="text-amber-800 font-medium">
                (Local development mode: external SMTP is not configured, so email attempts are safely logged without claiming delivery.)
              </span>
            )}
          </p>
        </div>
      </div>

      {emailInfo && !emailInfo.emailValid && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900 flex flex-wrap items-center justify-between gap-2">
          <span className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            Your registered email address is missing or invalid. Automated appointment emails cannot be delivered until updated.
          </span>
          <Link
            to="/patient/profile"
            className="px-3 py-1 rounded-lg bg-white border border-rose-200 text-rose-700 font-semibold hover:bg-rose-100"
          >
            Update Email in Profile
          </Link>
        </div>
      )}

      {emailInfo?.recentEmails?.length > 0 && (
        <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#172B3A] flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#0D9488]" />
              Your Appointment Email Delivery Log
            </h3>
            <span className="text-[11px] text-[#64748B]">
              {emailInfo.registeredEmail}
            </span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {emailInfo.recentEmails.slice(0, 5).map((em) => (
              <div key={em.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-[#172B3A]">{em.subject}</p>
                  <p className="text-[11px] text-[#64748B] tabular-nums">
                    {em.attemptTime ? em.attemptTime.slice(0, 19).replace('T', ' ') : ''} •{' '}
                    {em.appointmentId || 'General'}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    em.deliveryStatus === 'SENT'
                      ? 'bg-emerald-50 text-emerald-700'
                      : em.deliveryStatus === 'FAILED'
                      ? 'bg-rose-50 text-rose-700'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {em.deliveryStatus}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-[#E2E8F0] shadow-card overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-xs text-[#64748B]">Loading notifications...</p>
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications"
            description="Appointment confirmations and reminders will appear here."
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
