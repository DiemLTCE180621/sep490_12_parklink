const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');
const roleRepository = require('../repositories/roleRepository');
const emailService = require('../utils/emailService');
const platformFeeService = require('./platformFeeService');
const vehicleTypeRepository = require('../repositories/vehicleTypeRepository');
const amenityRepository = require('../repositories/amenityRepository');

const JWT_SECRET = process.env.JWT_SECRET || 'parklink_secret_key_2026';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';

const otpStore = new Map();

class AuthService {
  generateToken(user) {
    const roleName = user.role?.name || user.role || '';
    return jwt.sign(
      {
        userId: user.id,
        role: roleName,
        email: user.email,
        pwdVersion: user.password_hash ? user.password_hash.slice(-10) : ''
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );
  }

  sanitizeUser(user) {
    const { password_hash, ...sanitized } = user;
    return {
      ...sanitized,
      has_password: Boolean(password_hash)
    };
  }

  async getAmenities() {
    return await amenityRepository.findAll({ is_active: true });
  }

  async getContactInfo() {
    const admin = await userRepository.findAdminContact();
    return {
      email: admin?.email || 'parklink.service@gmail.com',
      phone_number: admin?.phone_number || '0900000000'
    };
  }

  async registerCustomer(data) {
    const { email, full_name, phone_number } = data;

    if (!email) {
      const error = new Error('Thiếu thông tin email!');
      error.status = 400;
      throw error;
    }

    const existingUser = await userRepository.findByEmail(email);
    if (existingUser) {
      const error = new Error('Địa chỉ email này đã được sử dụng!');
      error.status = 400;
      throw error;
    }

    let customerRole = await roleRepository.findByName('CUSTOMER');
    if (!customerRole) {
      customerRole = await roleRepository.createRole({
        name: 'CUSTOMER',
        description: 'Khách hàng thuê bãi đỗ xe'
      });
    }

    const tempPassword = emailService.generateRandomPassword();
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(tempPassword, salt);

    const newUser = await userRepository.createUser({
      email,
      full_name,
      phone_number,
      password_hash,
      role_id: customerRole.id,
      status: 'ACTIVE',
      requires_password_change: true
    });

    const emailResult = await emailService.sendCustomerWelcomeEmail({
      toEmail: email,
      fullName: full_name,
      tempPassword
    });

    return {
      user: this.sanitizeUser(newUser),
      tempPasswordMessage: 'Mật khẩu tạm thời đã được gửi về email của bạn.',
      simulatedTempPassword: emailResult.simulated ? tempPassword : undefined
    };
  }

  async registerProvider(data) {
    const {
      email,
      full_name,
      phone_number,
      facility_name,
      address,
      latitude,
      longitude,
      capacity,
      price_per_month,
      vehicle_types,
      amenity_ids,
      images,
      platform_fee_quote
    } = data;

    if (!email) {
      const error = new Error('Thiếu thông tin email!');
      error.status = 400;
      throw error;
    }

    const existingUser = await userRepository.findByEmail(email);
    if (existingUser) {
      const error = new Error('Địa chỉ email này đã được sử dụng!');
      error.status = 400;
      throw error;
    }

    const quotedFeeAmount = Number(platform_fee_quote?.fee_amount);
    if (
      platform_fee_quote?.fee_amount === undefined ||
      platform_fee_quote.fee_amount === null ||
      platform_fee_quote.fee_amount === '' ||
      !Number.isFinite(quotedFeeAmount)
    ) {
      const error = new Error('Vui lòng tải lại và xác nhận mức phí nền tảng trước khi đăng ký.');
      error.status = 400;
      throw error;
    }

    const slotCount = parseInt(capacity, 10);
    let feeCalculation;
    try {
      feeCalculation = await platformFeeService.calculateFeeBySlots(slotCount);
    } catch (error) {
      if (error.status === 404) {
        const feeChangedError = new Error('Gói phí nền tảng áp dụng đã thay đổi.');
        feeChangedError.status = 409;
        feeChangedError.code = 'PLATFORM_FEE_CHANGED';
        feeChangedError.currentFee = null;
        throw feeChangedError;
      }
      throw error;
    }

    if (quotedFeeAmount !== Number(feeCalculation.fee_amount)) {
      const error = new Error('Phí nền tảng đã thay đổi kể từ khi bạn mở biểu mẫu.');
      error.status = 409;
      error.code = 'PLATFORM_FEE_CHANGED';
      error.currentFee = feeCalculation;
      throw error;
    }

    const system_fee = feeCalculation.fee_amount;

    let providerRole = await roleRepository.findByName('PROVIDER');
    if (!providerRole) {
      providerRole = await roleRepository.createRole({
        name: 'PROVIDER',
        description: 'Chủ bãi đỗ xe (Parking Provider)'
      });
    }

    const tempPassword = emailService.generateRandomPassword();
    const salt = await bcrypt.genSalt(10);
    const password_hash = await bcrypt.hash(tempPassword, salt);

    const userData = {
      email,
      full_name,
      phone_number,
      password_hash,
      role_id: providerRole.id,
      status: 'PENDING',
      requires_password_change: true
    };

    let targetVehicleTypes = vehicle_types;
    if (!targetVehicleTypes || !Array.isArray(targetVehicleTypes) || targetVehicleTypes.length === 0) {
      const activeTypes = await vehicleTypeRepository.findActive();
      targetVehicleTypes = activeTypes.length > 0 ? [activeTypes[0].type_code] : [];
    }

    const facilityData = {
      name: facility_name,
      address: address || 'Phường Ninh Kiều, Thành phố Cần Thơ',
      latitude: latitude ? parseFloat(latitude) : 10.034185,
      longitude: longitude ? parseFloat(longitude) : 105.788326,
      capacity: slotCount,
      available_slots: slotCount,
      price_per_month: parseFloat(price_per_month),
      system_fee: system_fee,
      vehicle_types: targetVehicleTypes,
      verification_status: 'PENDING_REVIEW',
      payment_status: 'UNPAID',
      visibility_status: 'HIDDEN'
    };

    const newProvider = await userRepository.createProviderWithFacility(
      userData,
      facilityData,
      amenity_ids || [],
      images || []
    );

    const emailResult = await emailService.sendProviderPendingEmail({
      toEmail: email,
      fullName: full_name,
      facilityName: facility_name,
      systemFee: system_fee
    });

    return {
      user: this.sanitizeUser(newProvider),
      system_fee,
      message: 'Đăng ký thành công! Vui lòng chờ Quản trị viên xét duyệt.'
    };
  }

  async login(data) {
    const { email, password } = data;

    const user = await userRepository.findByEmail(email);
    if (!user) {
      const error = new Error('Email hoặc mật khẩu không chính xác!');
      error.status = 401;
      throw error;
    }

    if (user.status === 'PENDING') {
      const error = new Error('Tài khoản Chủ bãi xe của bạn đang chờ khảo sát và phê duyệt từ Quản trị viên!');
      error.status = 403;
      throw error;
    }

    if (user.status === 'BLOCKED' || user.status === 'INACTIVE' || user.status === 'REJECTED') {
      const error = new Error('Tài khoản của bạn đã bị khóa hoặc bị từ chối!');
      error.status = 403;
      throw error;
    }

    if (!user.password_hash) {
      const error = new Error('Tài khoản chưa có mật khẩu!');
      error.status = 401;
      throw error;
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      const error = new Error('Email hoặc mật khẩu không chính xác!');
      error.status = 401;
      throw error;
    }

    const token = this.generateToken(user);
    return {
      user: this.sanitizeUser(user),
      token
    };
  }

  async googleLogin({ credential }) {
    if (!credential) {
      const error = new Error('Thiếu mã xác thực Google Credential!');
      error.status = 400;
      throw error;
    }

    let payload;
    try {
      const googleResponse = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`);
      if (!googleResponse.ok) {
        throw new Error('Token Google không hợp lệ hoặc đã hết hạn!');
      }
      payload = await googleResponse.json();
    } catch (err) {
      const error = new Error('Không thể xác thực danh tính với Google: ' + (err.message || 'Lỗi kết nối'));
      error.status = 401;
      throw error;
    }

    const { email, name, picture, email_verified } = payload;
    if (!email || !email_verified) {
      const error = new Error('Tài khoản Google này chưa được xác minh email!');
      error.status = 400;
      throw error;
    }

    let user = await userRepository.findByEmail(email);

    if (user) {
      if (user.status === 'PENDING') {
        const error = new Error('Tài khoản Chủ bãi xe của bạn đang chờ khảo sát và phê duyệt từ Quản trị viên!');
        error.status = 403;
        throw error;
      }

      if (user.status === 'BLOCKED' || user.status === 'INACTIVE' || user.status === 'REJECTED') {
        const error = new Error('Tài khoản của bạn đã bị khóa hoặc bị từ chối!');
        error.status = 403;
        throw error;
      }

      if (!user.avatar_url && picture) {
        user = await userRepository.updateUser(user.id, { avatar_url: picture });
      }
    } else {
      let customerRole = await roleRepository.findByName('CUSTOMER');
      if (!customerRole) {
        customerRole = await roleRepository.createRole({
          name: 'CUSTOMER',
          description: 'Khách hàng thuê bãi đỗ xe'
        });
      }

      user = await userRepository.createUser({
        email,
        full_name: (name || email.split('@')[0]).slice(0, 50),
        phone_number: '',
        avatar_url: picture || null,
        password_hash: null,
        requires_password_change: false,
        status: 'ACTIVE',
        role_id: customerRole.id
      });
    }

    const token = this.generateToken(user);

    return {
      user: this.sanitizeUser(user),
      token,
      message: 'Đăng nhập Google thành công!'
    };
  }

  async changePassword({ userId, oldPassword, newPassword }) {
    const user = await userRepository.findById(userId);
    if (!user) {
      const error = new Error('Không tìm thấy người dùng!');
      error.status = 404;
      throw error;
    }

    if (!user.requires_password_change) {
      if (!oldPassword) {
        const error = new Error('Vui lòng cung cấp mật khẩu hiện tại!');
        error.status = 400;
        throw error;
      }
      if (user.password_hash) {
        const isMatch = await bcrypt.compare(oldPassword, user.password_hash);
        if (!isMatch) {
          const error = new Error('Mật khẩu hiện tại không chính xác!');
          error.status = 400;
          throw error;
        }
      }
    }

    if (user.password_hash) {
      const isSamePassword = await bcrypt.compare(newPassword, user.password_hash);
      if (isSamePassword) {
        const error = new Error('Mật khẩu mới không được trùng với mật khẩu hiện tại!');
        error.status = 400;
        throw error;
      }
    }

    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    const updatedUser = await userRepository.updateUserPassword(userId, newPasswordHash, false);
    const newToken = this.generateToken(updatedUser);
    return {
      user: this.sanitizeUser(updatedUser),
      token: newToken
    };
  }

  async requestPasswordReset(email) {
    if (!email) {
      const error = new Error('Vui lòng nhập email!');
      error.status = 400;
      throw error;
    }

    const user = await userRepository.findByEmail(email);
    if (!user || user.role?.name === 'ADMIN') {
      const error = new Error('Không tìm thấy tài khoản với email này trong hệ thống!');
      error.status = 404;
      throw error;
    }

    if (user.status === 'PENDING') {
      const error = new Error('Tài khoản Chủ bãi xe đang chờ khảo sát và phê duyệt từ Quản trị viên, chưa thể sử dụng chức năng quên mật khẩu!');
      error.status = 403;
      throw error;
    }

    if (user.status === 'BLOCKED' || user.status === 'INACTIVE' || user.status === 'REJECTED') {
      const error = new Error('Tài khoản đã bị khóa hoặc bị từ chối!');
      error.status = 403;
      throw error;
    }

    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expiresAt = Date.now() + 15 * 60 * 1000;

    otpStore.set(user.email, {
      code: otpCode,
      expiresAt,
      attempts: 0
    });

    const emailResult = await emailService.sendPasswordResetOTPEmail({
      toEmail: user.email,
      fullName: user.full_name,
      otpCode
    });

    return {
      message: 'Mã OTP đã được gửi đến email của bạn.',
      simulatedOtp: emailResult.simulated ? otpCode : undefined
    };
  }

  async verifyAndResetPassword({ email, otpCode, newPassword }) {
    if (!email || !otpCode || !newPassword) {
      const error = new Error('Vui lòng nhập đầy đủ email, mã OTP và mật khẩu mới!');
      error.status = 400;
      throw error;
    }

    const user = await userRepository.findByEmail(email);
    if (!user || user.role?.name === 'ADMIN') {
      const error = new Error('Không tìm thấy tài khoản!');
      error.status = 404;
      throw error;
    }

    if (user.status === 'PENDING') {
      const error = new Error('Tài khoản Chủ bãi xe đang chờ khảo sát và phê duyệt từ Quản trị viên, chưa thể đặt lại mật khẩu!');
      error.status = 403;
      throw error;
    }

    if (user.status === 'BLOCKED' || user.status === 'INACTIVE' || user.status === 'REJECTED') {
      const error = new Error('Tài khoản của bạn đã bị khóa hoặc bị từ chối!');
      error.status = 403;
      throw error;
    }

    const MAX_ATTEMPTS = 5;
    const otpRecord = otpStore.get(user.email);

    if (!otpRecord) {
      const error = new Error('Mã OTP không hợp lệ hoặc đã hết hạn.');
      error.status = 400;
      throw error;
    }

    if (otpRecord.expiresAt < Date.now()) {
      otpStore.delete(user.email);
      const error = new Error('Mã OTP đã hết hạn (15 phút)! Vui lòng bấm gửi yêu cầu mã OTP mới.');
      error.status = 400;
      throw error;
    }

    if (otpRecord.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(user.email);
      const error = new Error('Bạn đã nhập sai OTP quá số lần quy định. Vui lòng yêu cầu mã OTP mới.');
      error.status = 400;
      throw error;
    }

    if (otpRecord.code !== otpCode) {
      otpRecord.attempts += 1;

      if (otpRecord.attempts >= MAX_ATTEMPTS) {
        otpStore.delete(user.email);
        const error = new Error('Bạn đã nhập sai OTP quá số lần quy định. Vui lòng yêu cầu mã OTP mới.');
        error.status = 400;
        throw error;
      }

      const remaining = MAX_ATTEMPTS - otpRecord.attempts;
      const error = new Error(`Mã OTP không chính xác. Bạn còn ${remaining} lần thử.`);
      error.status = 400;
      throw error;
    }

    const salt = await bcrypt.genSalt(10);
    const newPasswordHash = await bcrypt.hash(newPassword, salt);

    await userRepository.updateUserPassword(user.id, newPasswordHash, false);
    otpStore.delete(user.email);

    return {
      message: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập lại.'
    };
  }

  async getCurrentUser(userId) {
    const user = await userRepository.findById(userId);
    if (!user) {
      const error = new Error('Không tìm thấy người dùng!');
      error.status = 404;
      throw error;
    }
    return this.sanitizeUser(user);
  }

  async updateProfile(userId, { full_name, phone_number, address, avatar_url }) {
    const userService = require('./userService');
    return await userService.updateUserProfile(userId, { full_name, phone_number, address, avatar_url });
  }
}

module.exports = new AuthService();
