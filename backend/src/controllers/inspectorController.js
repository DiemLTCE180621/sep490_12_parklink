const inspectorService = require("../services/inspectorService");
const facilityRepository = require("../repositories/facilityRepository");

function identifyImage(buffer) {
  if (!buffer) return null;
  if (buffer.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return "image/png";
  if (buffer.subarray(0, 3).toString("hex") === "ffd8ff") return "image/jpeg";
  if (buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

class InspectorController {
  /**
   * Lấy danh sách bãi đỗ xe đang chờ khảo sát được phân công cho nhân viên hiện tại
   */
  async getPreparingFacilities(req, res, next) {
    try {
      const inspectorId = req.currentUser.id;
      if (!inspectorId) {
        return res.status(401).json({ status: "fail", message: "Không xác định được danh tính nhân viên khảo sát!" });
      }
      const facilities = await inspectorService.getPreparingFacilities(inspectorId);
      res.json({ status: "success", data: facilities });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Lấy thông tin chi tiết một cơ sở cần khảo sát
   */
  async getFacilityDetails(req, res, next) {
    try {
      const facilityId = parseInt(req.params.id, 10);
      if (isNaN(facilityId)) {
        return res.status(400).json({ status: "fail", message: "ID bãi đỗ xe không hợp lệ" });
      }
      const inspectorId = req.currentUser.id;
      const facility = await inspectorService.getFacilityDetails(facilityId, inspectorId);
      res.set("Cache-Control", "no-store");
      res.json({ status: "success", data: facility });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ status: "fail", message: error.message });
      }
      next(error);
    }
  }

  async getRegistrationIdCardImage(req, res, next) {
    try {
      const facilityId = Number(req.params.id);
      if (!Number.isInteger(facilityId) || facilityId <= 0 || facilityId > 2147483647) {
        return res.status(400).json({ status: "fail", message: "ID bãi đỗ xe không hợp lệ" });
      }

      const inspectorId = req.user.role === "ADMIN" ? null : req.currentUser.id;
      const review = await facilityRepository.findRegistrationIdCardImage(facilityId, inspectorId);
      if (!review) {
        return res.status(404).json({ status: "fail", message: "Không tìm thấy ảnh CCCD." });
      }
      res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
      res.type(review.id_card_type).send(Buffer.from(review.id_card_image));
    } catch (error) {
      next(error);
    }
  }

  async rejectInspection(req, res, next) {
    try {
      const facilityId = Number(req.params.id);
      if (!Number.isInteger(facilityId) || facilityId <= 0 || facilityId > 2147483647) {
        return res.status(400).json({ status: "fail", message: "ID bãi đỗ xe không hợp lệ" });
      }

      await inspectorService.rejectInspection(facilityId, req.body?.reason, req.currentUser.id);
      res.json({ status: "success", message: "Đã từ chối hồ sơ cơ sở." });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ status: "fail", message: error.message });
      }
      next(error);
    }
  }

  /**
   * Submit kết quả khảo sát
   */
  async submitInspection(req, res, next) {
    try {
      const facilityId = Number(req.params.id);
      const { capacity, address, latitude, longitude, idCardNumber } = req.body || {};
      const images = typeof req.body?.images === "string" ? [req.body.images] : req.body?.images;
      
      if (!Number.isInteger(facilityId) || facilityId <= 0 || facilityId > 2147483647) {
        return res.status(400).json({ status: "fail", message: "ID bãi đỗ xe không hợp lệ" });
      }
      const actualCapacity = Number(capacity);
      if (!Number.isInteger(actualCapacity) || actualCapacity <= 0 || actualCapacity > 2147483647 ||
          !Array.isArray(images) || images.length === 0 ||
          images.some((image) => typeof image !== "string" || !image.trim() || image.length > 500)) {
        return res.status(400).json({ status: "fail", message: "Vui lòng cung cấp sức chứa và hình ảnh hợp lệ" });
      }

      const actualLatitude = Number(latitude);
      const actualLongitude = Number(longitude);
      if (typeof address !== "string" || !address.trim() || address.trim().length > 255 ||
          latitude === undefined || latitude === null || latitude === "" ||
          longitude === undefined || longitude === null || longitude === "" ||
          !Number.isFinite(actualLatitude) || actualLatitude < -90 || actualLatitude > 90 ||
          !Number.isFinite(actualLongitude) || actualLongitude < -180 || actualLongitude > 180) {
        return res.status(400).json({ status: "fail", message: "Vui lòng cung cấp địa chỉ và tọa độ thực tế hợp lệ" });
      }

      if (typeof idCardNumber !== "string" || !/^\d{12}$/.test(idCardNumber.trim())) {
        return res.status(400).json({ status: "fail", message: "Số CCCD phải gồm đúng 12 chữ số." });
      }
      const idCardImage = req.file?.buffer;
      const idCardType = identifyImage(idCardImage);
      if (!idCardType) {
        return res.status(400).json({ status: "fail", message: "Vui lòng đính kèm ảnh mặt trước CCCD (JPG, PNG hoặc WebP)." });
      }

      await inspectorService.submitInspection(facilityId, {
        capacity: actualCapacity,
        images,
        address: address.trim(),
        latitude: actualLatitude,
        longitude: actualLongitude,
        idCardNumber: idCardNumber.trim(),
        idCardImage,
        idCardType,
      }, req.currentUser.id);
      res.json({
        status: "success",
        message: "Gửi kết quả khảo sát thành công. Đang chờ Admin phê duyệt cuối cùng."
      });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ status: "fail", message: error.message });
      }
      next(error);
    }
  }
}

module.exports = new InspectorController();
