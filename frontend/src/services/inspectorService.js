import api from './api';

const inspectorService = {
  getPreparingFacilities: async () => {
    return await api.get('/inspector/facilities/preparing');
  },

  getFacilityDetails: async (id) => {
    return await api.get(`/inspector/facilities/${id}`);
  },

  submitInspection: async (id, data) => {
    const { images, ...fields } = data;
    const report = new FormData();
    Object.entries(fields).forEach(([key, value]) => report.append(key, value));
    images.forEach((image) => report.append('images', image));
    return await api.put(`/inspector/facilities/${id}/inspect`, report, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  rejectInspection: async (id, reason) => {
    return await api.put(`/inspector/facilities/${id}/reject`, { reason });
  },

  getIdCardImage: async (id, isInspector, signal) => {
    const base = isInspector ? '/inspector/facilities' : '/admin/registrations';
    return await api.get(`${base}/${id}/id-card-image`, { responseType: 'blob', signal });
  },
};

export default inspectorService;
