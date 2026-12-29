import { PATIENT_AVATAR_PRESETS } from '../data/mockClinicData';
import { getClinicTodayIST } from '../utils/clinicHelpers';

export const patientService = {
  createPatientRecord(formData, currentCount = 0) {
    const nextNum = 2041 + currentCount;
    return {
      id: `PAT-${Date.now()}`,
      code: `PT-${nextNum}`,
      fullName: formData.fullName.trim(),
      dob: formData.dob,
      age: Number(formData.age),
      gender: formData.gender,
      phone: formData.phone.trim(),
      email: formData.email.trim(),
      address: formData.address?.trim() || 'Bengaluru, Karnataka',
      emergencyContactName: formData.emergencyContactName?.trim() || 'Emergency Contact',
      emergencyContactPhone: formData.emergencyContactPhone?.trim() || '',
      emergencyContact: formData.emergencyContactName
        ? `${formData.emergencyContactName.trim()} • ${formData.emergencyContactPhone?.trim() || ''}`
        : formData.emergencyContact?.trim() || 'On File',
      preferredDepartment: formData.preferredDepartment,
      adminNotes: formData.adminNotes?.trim() || 'Registered via front-desk intake.',
      avatar: formData.avatar ?? PATIENT_AVATAR_PRESETS[0],
      registeredAt: getClinicTodayIST(),
      isActive: true,
    };
  },

  filterPatients(patients, { search = '', department = 'All' } = {}) {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      if (department !== 'All' && p.preferredDepartment !== department) return false;
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.phone.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q)
      );
    });
  },
};
