import api from './api';

const userService = {
  getUsersList: async (params = {}) => {
    return await api.get('/admin/users', { params });
  },

  getUserDetails: async (id) => {
    return await api.get(`/admin/users/${id}`);
  },

  updateUser: async (id, data) => {
    return await api.put(`/admin/users/${id}`, data);
  },

  forceResetPassword: async (id) => {
    return await api.post(`/admin/users/${id}/reset-password`);
  },

  toggleUserStatus: async (id) => {
    return await api.put(`/admin/users/${id}/toggle-status`);
  }
};

export default userService;
