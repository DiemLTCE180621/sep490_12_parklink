import api from './api';

const platformFeeService = {

  getPlatformFees: async () => {
    return await api.get('/platform-fees');
  },

  getActiveFees: async () => {
    return await api.get('/platform-fees/active');
  },

  getPlatformFeeById: async (id) => {
    return await api.get(`/platform-fees/${id}`);
  },

  createPlatformFee: async (data) => {
    return await api.post('/platform-fees', data);
  },

  updatePlatformFee: async (id, data) => {
    return await api.put(`/platform-fees/${id}`, data);
  },

  togglePlatformFeeStatus: async (id) => {
    return await api.patch(`/platform-fees/${id}/toggle-status`);
  },

  calculatePlatformFee: async (slots) => {
    return await api.get('/platform-fees/calculate', {
      params: { slots }
    });
  }
};

export default platformFeeService;
