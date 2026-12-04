const facilityRepository = require("../repositories/facilityRepository");
const facilityRegistrationService = require("./facilityRegistrationService");

class InspectorService {
  /**
   * Lấy danh sách bãi đỗ xe đang chờ khảo sát (PREPARING)
   * Có thể lọc theo ID của Nhân viên khảo sát phụ trách
   * @param {number|null} inspectorId
   */
  async getPreparingFacilities(inspectorId = null) {
    return await facilityRepository.findPreparingFacilities(inspectorId);
  }

  /**
   * Lấy chi tiết cơ sở bãi đỗ xe cần khảo sát
   * @param {number} facilityId
   * @param {number|null} inspectorId - ID của nhân viên đang đăng nhập
   */
  async getFacilityDetails(facilityId, inspectorId, includeRegistrationReview = true) {
    const facility = await facilityRepository.findById(facilityId);
    if (!facility) {
      throw Object.assign(new Error("Bãi đỗ xe không tồn tại!"), { status: 404 });
    }
    // Chỉ nhân viên được phân công mới có quyền xem chi tiết hồ sơ khảo sát
    if (!inspectorId || facility.assigned_inspector_id !== inspectorId) {
      throw Object.assign(
        new Error("Bạn chỉ có quyền truy cập cơ sở được phân công cho mình."),
        { status: 403 }
      );
    }
    if (facility.provider) {
      delete facility.provider.password_hash;
    }
    if (includeRegistrationReview) {
      facility.registration_review = await facilityRepository.findRegistrationReview(facilityId, inspectorId);
    }
    return facility;
  }

  async getPendingAssignment(facilityId, inspectorId) {
    const facility = await this.getFacilityDetails(facilityId, inspectorId, false);
    if (facility.verification_status !== "PREPARING") {
      throw Object.assign(new Error("Bãi đỗ xe không còn ở trạng thái chờ khảo sát."), { status: 409 });
    }
    return facility;
  }

  async submitInspection(facilityId, inspection, inspectorId) {
    await this.getPendingAssignment(facilityId, inspectorId);
    return facilityRepository.inspectFacility(facilityId, inspectorId, inspection);
  }

  async rejectInspection(facilityId, reason, inspectorId) {
    const facility = await this.getPendingAssignment(facilityId, inspectorId);
    return facilityRegistrationService.rejectRegistration(facility, reason, inspectorId);
  }
}

module.exports = new InspectorService();
