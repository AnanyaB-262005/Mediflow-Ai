export const doctorService = {
  createOrUpdateDoctor(payload) {
    if (payload.id) {
      return { isNew: false, doctor: payload };
    }
    return {
      isNew: true,
      doctor: {
        ...payload,
        id: `DOC-${Date.now()}`,
        phone: payload.phone || '+1 (555) 810-1000',
        email:
          payload.email ||
          `${payload.name.toLowerCase().replace(/[^a-z]+/g, '.')}@mediflowai.org`,
        experienceYears: Number(payload.experienceYears) || 5,
        photo:
          payload.photo ||
          'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=320&q=80',
      },
    };
  },

  filterDoctors(doctors, { search = '', department = 'All', onlyAvailable = false } = {}) {
    const q = search.trim().toLowerCase();
    return doctors.filter((doc) => {
      if (department !== 'All' && doc.department !== department) return false;
      if (onlyAvailable && !doc.available) return false;
      if (!q) return true;
      return (
        doc.name.toLowerCase().includes(q) ||
        doc.specialization.toLowerCase().includes(q) ||
        doc.department.toLowerCase().includes(q) ||
        doc.room.toLowerCase().includes(q)
      );
    });
  },
};

