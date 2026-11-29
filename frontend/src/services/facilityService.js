import api from './api';

const facilityService = {

  async searchFacilities(params) {
    return await api.get('/facilities/search', { params });
  },


  async getFacilityById(id) {
    return await api.get(`/facilities/${id}`);
  },


  async getAllAmenities() {
    return await api.get('/facilities/amenities');
  },

  //compare 2-4 facilities
  async compareFacilities(ids, location = null) {
    const params = { ids: ids.join(',') };
    if (Array.isArray(location) && location.length === 2) {
      params.lat = location[0];
      params.lng = location[1];
    }

    return await api.get('/facilities/compare', {
      params
    });
  },

  async getFacilityDetails(id) {
    return await api.get(`/facilities/${id}`);
  },

  async getFacilityAvailability(id) {
    return await api.get(`/facilities/${id}/availability`);
  }
};

export default facilityService;
