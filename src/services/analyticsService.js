import { DEPARTMENTS } from '../data/mockClinicData';
import { addDaysToDate, computeNoShowRisk, formatShortDate, getClinicTodayIST } from '../utils/clinicHelpers';

export const analyticsService = {
  getUpcomingRiskQueue(appointments, patients, doctors) {
    const today = getClinicTodayIST();
    return appointments
      .filter(
        (a) =>
          a.date >= today &&
          ['Booked', 'Confirmed', 'Pending'].includes(a.status)
      )
      .map((apt) => ({
        ...apt,
        patient: patients.find((p) => p.id === apt.patientId),
        doctor: doctors.find((d) => d.id === apt.doctorId),
        risk: computeNoShowRisk(apt, appointments),
      }))
      .sort((a, b) => b.risk.probability - a.risk.probability);
  },

  getDailyForecast(appointments, daysBack = 6, daysForward = 5) {
    const today = getClinicTodayIST();
    const offsets = [];
    for (let i = -daysBack; i <= daysForward; i++) offsets.push(i);
    return offsets.map((offset) => {
      const d = addDaysToDate(today, offset);
      const count = appointments.filter((a) => a.date === d).length;
      const isFuture = offset > 0;
      const baselineActual = Math.max(count, 2 + ((offset + 10) % 4));
      return {
        date: d,
        label: formatShortDate(d).replace(/,?\s*\d{4}$/, ''),
        actual: isFuture ? null : count || baselineActual,
        predicted: Math.max(4, (count || 3) + (offset % 2 === 0 ? 2 : 1)),
      };
    });
  },

  getDepartmentDemand(appointments) {
    return DEPARTMENTS.map((dept, i) => {
      const deptAppts = appointments.filter((a) => a.department === dept);
      return {
        department: dept,
        label: dept.replace('Outpatient ', '').replace(' & Audiology', ''),
        actual: deptAppts.length,
        completed: deptAppts.filter((a) => a.status === 'Completed').length,
        cancelled: deptAppts.filter((a) =>
          ['Cancelled', 'Missed'].includes(a.status)
        ).length,
        predicted: deptAppts.length + 3 + (i % 3),
      };
    });
  },
};
