const platformFeeRepository = require('../repositories/platformFeeRepository');

class PlatformFeeService {
 
  async getAllFees(userRole) {
    if (userRole === 'ADMIN') {
      return await platformFeeRepository.findAll();
    }
    // Dành cho Parking Provider
    return await platformFeeRepository.findActiveFees();
  }

  async getFeeById(id, userRole) {
    const fee = await platformFeeRepository.findById(id);
    if (!fee) {
      const error = new Error('Không tìm thấy gói phí nền tảng yêu cầu!');
      error.status = 404;
      throw error;
    }

    if (userRole === 'PROVIDER' && !fee.is_active) {
      const error = new Error('Gói phí này hiện đã tạm ngưng hoặc không còn khả dụng!');
      error.status = 403;
      throw error;
    }

    return fee;
  }

  async createFee(data) {
    const { name, min_slots, max_slots, fee_amount, description, is_active } = data;

    const existingName = await platformFeeRepository.findByName(name.trim());
    if (existingName) {
      const error = new Error(`Tên biểu phí "${name}" đã tồn tại trên hệ thống!`);
      error.status = 400;
      throw error;
    }

    const minSlots = parseInt(min_slots, 10);
    if (isNaN(minSlots) || minSlots < 1) {
      const error = new Error('Số lượng slot tối thiểu (min_slots) phải là số nguyên >= 1!');
      error.status = 400;
      throw error;
    }

    if (minSlots > 15) {
      const error = new Error('Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ!');
      error.status = 400;
      throw error;
    }

    if (max_slots === null || max_slots === undefined || max_slots === '' || max_slots === 'null') {
      const error = new Error('Vui lòng nhập số lượng slot tối đa (Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ)!');
      error.status = 400;
      throw error;
    }

    const maxSlots = parseInt(max_slots, 10);
    if (isNaN(maxSlots) || maxSlots < minSlots) {
      const error = new Error('Số lượng slot tối đa (max_slots) phải lớn hơn hoặc bằng slot tối thiểu!');
      error.status = 400;
      throw error;
    }

    if (maxSlots > 15) {
      const error = new Error('Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ!');
      error.status = 400;
      throw error;
    }

    // Kiểm tra trùng khung slot với các gói phí hiện có
    const allFees = await platformFeeRepository.findAll();
    for (const fee of allFees) {
      const existingMin = fee.min_slots;
      const existingMax = fee.max_slots !== null ? fee.max_slots : 15;

      // Công thức kiểm tra giao thoa: minA <= maxB && maxA >= minB
      if (minSlots <= existingMax && maxSlots >= existingMin) {
        const error = new Error(
          `Khung quy mô (${minSlots} - ${maxSlots} chỗ) bị trùng với gói "${fee.name}" (${existingMin} - ${existingMax} chỗ)!`
        );
        error.status = 400;
        throw error;
      }
    }

    const amount = parseFloat(fee_amount);
    if (isNaN(amount) || amount < 0) {
      const error = new Error('Mức phí nền tảng (fee_amount) phải là một số dương hợp lệ!');
      error.status = 400;
      throw error;
    }

    const newFeeData = {
      name: name.trim(),
      min_slots: minSlots,
      max_slots: maxSlots,
      fee_amount: amount,
      description: description ? description.trim() : null,
      is_active: is_active !== undefined ? Boolean(is_active) : true
    };

    return await platformFeeRepository.create(newFeeData);
  }

  async updateFee(id, data) {
    const existingFee = await platformFeeRepository.findById(id);
    if (!existingFee) {
      const error = new Error('Không tìm thấy gói phí nền tảng cần cập nhật!');
      error.status = 404;
      throw error;
    }

    if (data.name && data.name.trim().toLowerCase() !== existingFee.name.toLowerCase()) {
      const duplicate = await platformFeeRepository.findByName(data.name.trim());
      if (duplicate && duplicate.id !== id) {
        const error = new Error(`Tên biểu phí "${data.name}" đã tồn tại!`);
        error.status = 400;
        throw error;
      }
    }

    const updateData = {};
    if (data.name !== undefined) updateData.name = data.name.trim();

    let targetMin = existingFee.min_slots;
    if (data.min_slots !== undefined) {
      const minSlots = parseInt(data.min_slots, 10);
      if (isNaN(minSlots) || minSlots < 1) {
        const error = new Error('Số lượng slot tối thiểu phải là số nguyên >= 1!');
        error.status = 400;
        throw error;
      }
      if (minSlots > 15) {
        const error = new Error('Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ!');
        error.status = 400;
        throw error;
      }
      targetMin = minSlots;
      updateData.min_slots = minSlots;
    }

    let targetMax = existingFee.max_slots;
    if (data.max_slots !== undefined) {
      if (data.max_slots === null || data.max_slots === '' || data.max_slots === 'null') {
        const error = new Error('Vui lòng nhập số lượng slot tối đa (Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ)!');
        error.status = 400;
        throw error;
      } else {
        const maxSlots = parseInt(data.max_slots, 10);
        if (isNaN(maxSlots) || maxSlots < targetMin) {
          const error = new Error('Số lượng slot tối đa phải lớn hơn hoặc bằng slot tối thiểu!');
          error.status = 400;
          throw error;
        }
        if (maxSlots > 15) {
          const error = new Error('Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ!');
          error.status = 400;
          throw error;
        }
        targetMax = maxSlots;
        updateData.max_slots = maxSlots;
      }
    }

    // check trùng
    const finalMin = updateData.min_slots !== undefined ? updateData.min_slots : existingFee.min_slots;
    const finalMax = updateData.max_slots !== undefined ? updateData.max_slots : (existingFee.max_slots || 15);

    const allFees = await platformFeeRepository.findAll();
    for (const fee of allFees) {
      if (fee.id === id) continue; // Bỏ qua gói hiện tại đang sửa

      const existingMin = fee.min_slots;
      const existingMax = fee.max_slots !== null ? fee.max_slots : 15;

      // Công thức kiểm tra giao thoa: minA <= maxB && maxA >= minB
      if (finalMin <= existingMax && finalMax >= existingMin) {
        const error = new Error(
          `Khung quy mô (${finalMin} - ${finalMax} chỗ) bị trùng với gói "${fee.name}" (${existingMin} - ${existingMax} chỗ)!`
        );
        error.status = 400;
        throw error;
      }
    }

    if (data.fee_amount !== undefined) {
      const amount = parseFloat(data.fee_amount);
      if (isNaN(amount) || amount < 0) {
        const error = new Error('Mức phí phải là số dương hợp lệ!');
        error.status = 400;
        throw error;
      }
      updateData.fee_amount = amount;
    }
    if (data.description !== undefined) updateData.description = data.description ? data.description.trim() : null;
    if (data.is_active !== undefined) updateData.is_active = Boolean(data.is_active);

    return await platformFeeRepository.update(id, updateData);
  }

  async toggleFeeStatus(id) {
    const existingFee = await platformFeeRepository.findById(id);
    if (!existingFee) {
      const error = new Error('Không tìm thấy gói phí nền tảng!');
      error.status = 404;
      throw error;
    }

    const nextStatus = !existingFee.is_active;
    const updatedFee = await platformFeeRepository.updateStatus(id, nextStatus);

    return {
      fee: updatedFee,
      action: nextStatus ? 'ACTIVATED' : 'DEACTIVATED',
      message: `Đã ${nextStatus ? 'kích hoạt' : 'vô hiệu hóa'} gói phí "${updatedFee.name}" thành công!`
    };
  }

  async calculateFeeBySlots(slotCount) {
    const slots = parseInt(slotCount, 10);
    if (isNaN(slots) || slots < 1) {
      const error = new Error('Số lượng chỗ đỗ xe (slots) phải là số nguyên dương!');
      error.status = 400;
      throw error;
    }

    if (slots > 15) {
      const error = new Error('Mô hình hộ gia đình chỉ hỗ trợ tối đa 15 chỗ đỗ!');
      error.status = 400;
      throw error;
    }

    const matchedFee = await platformFeeRepository.findFeeBySlots(slots);
    if (!matchedFee) {
      const error = new Error(`Chưa có gói phí nền tảng phù hợp với quy mô ${slots} chỗ đỗ! Vui lòng liên hệ Quản trị viên.`);
      error.status = 404;
      throw error;
    }

    return {
      fee_id: matchedFee.id,
      name: matchedFee.name,
      min_slots: matchedFee.min_slots,
      max_slots: matchedFee.max_slots,
      slots: slots,
      fee_amount: parseFloat(matchedFee.fee_amount),
      description: matchedFee.description
    };
  }
}

module.exports = new PlatformFeeService();
