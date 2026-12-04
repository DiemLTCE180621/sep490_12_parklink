const facilityRepository = require("../repositories/facilityRepository");
const emailService = require("../utils/emailService");

async function rejectRegistration(facility, reason, inspectorId) {
  const rejectionReason = typeof reason === "string" ? reason.trim() : "";
  if ((inspectorId && !rejectionReason) || rejectionReason.length > 1000) {
    throw Object.assign(new Error("Vui lòng nhập lý do từ chối, tối đa 1000 ký tự."), { status: 400 });
  }

  const message = rejectionReason || "Hồ sơ bãi đỗ xe không đạt yêu cầu của ParkLink.";
  const updatedFacility = await facilityRepository.rejectFacility(facility, message, inspectorId);
  await emailService.sendFacilityRejectedEmail({
    toEmail: facility.provider.email,
    fullName: facility.provider.full_name,
    facilityName: facility.name,
    reason: message,
  });
  return updatedFacility;
}

module.exports = { rejectRegistration };
