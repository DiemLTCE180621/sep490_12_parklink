const crypto = require('crypto');

const OTP_TTL_MS = 5 * 60 * 1000; // 5 phút
const MAX_ATTEMPTS = 5;

const otpMap = new Map();

function generateOtpCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function pruneExpiredOtps(now = Date.now()) {
  for (const [key, entry] of otpMap.entries()) {
    if (now > entry.expiresAt) {
      otpMap.delete(key);
    }
  }
}

function generateAndSaveOtp(key) {
  const now = Date.now();
  pruneExpiredOtps(now);
  const code = generateOtpCode();
  otpMap.set(key, {
    code,
    expiresAt: now + OTP_TTL_MS,
    attempts: 0
  });
  return {
    code,
    expiresInSeconds: Math.floor(OTP_TTL_MS / 1000)
  };
}

function verifyAndConsumeOtp(key, inputOtp) {
  const cleanInput = String(inputOtp || '').trim();
  if (!cleanInput || !/^\d{6}$/.test(cleanInput)) {
    return { valid: false, message: 'Vui lòng nhập đầy đủ mã OTP gồm 6 chữ số!' };
  }

  const entry = otpMap.get(key);
  if (!entry) {
    return { valid: false, message: 'Mã OTP chưa được gửi hoặc đã hết hạn. Vui lòng yêu cầu gửi lại mã mới!' };
  }

  if (Date.now() > entry.expiresAt) {
    otpMap.delete(key);
    return { valid: false, message: 'Mã OTP đã hết hạn (quá 5 phút). Vui lòng yêu cầu gửi lại mã mới!' };
  }

  if (entry.code !== cleanInput) {
    entry.attempts += 1;
    if (entry.attempts >= MAX_ATTEMPTS) {
      otpMap.delete(key);
      return { valid: false, message: 'Bạn đã nhập sai mã OTP quá nhiều lần. Vui lòng yêu cầu gửi lại mã mới!' };
    }
    return {
      valid: false,
      message: `Mã OTP không chính xác! (Còn ${MAX_ATTEMPTS - entry.attempts} lần thử)`
    };
  }

  otpMap.delete(key);
  return { valid: true };
}

function maskEmail(email = '') {
  const parts = String(email).split('@');
  if (parts.length !== 2) return email;
  const [name, domain] = parts;
  if (name.length <= 2) return `${name[0] || '*'}*@${domain}`;
  return `${name.slice(0, 2)}***@${domain}`;
}

module.exports = {
  generateAndSaveOtp,
  verifyAndConsumeOtp,
  maskEmail,
  OTP_TTL_MS
};
