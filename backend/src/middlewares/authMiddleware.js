const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/userRepository');

const JWT_SECRET = process.env.JWT_SECRET || 'parklink_secret_key_2026';

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      status: 'fail',
      message: 'Bạn chưa đăng nhập hoặc Token xác thực không tồn tại!'
    });
  }

  jwt.verify(token, JWT_SECRET, async (err, decodedUser) => {
    if (err) {
      return res.status(401).json({
        status: 'fail',
        message: 'Token xác thực đã hết hạn hoặc không hợp lệ!'
      });
    }

    try {
      const user = await userRepository.findAuthUserById(decodedUser.userId);
      if (!user) {
        return res.status(401).json({
          status: 'fail',
          message: 'Tài khoản không tồn tại hoặc đã bị xóa khỏi hệ thống!'
        });
      }

      if (user.status === 'BLOCKED' || user.status === 'REJECTED' || user.status === 'PENDING' || user.status === 'INACTIVE') {
        return res.status(403).json({
          status: 'fail',
          code: 'ACCOUNT_BLOCKED',
          message: 'Tài khoản của bạn chưa được kích hoạt hoặc đã bị khóa! Vui lòng liên hệ Quản trị viên.'
        });
      }

      if (decodedUser.pwdVersion && user.password_hash) {
        const currentPwdVersion = user.password_hash.slice(-10);
        if (decodedUser.pwdVersion !== currentPwdVersion) {
          return res.status(401).json({
            status: 'fail',
            code: 'PASSWORD_RESET_FORCE_LOGOUT',
            message: 'Mật khẩu tài khoản đã được đặt lại. Phiên đăng nhập đã hết hiệu lực, vui lòng đăng nhập lại!'
          });
        }
      }

      req.user = decodedUser;
      if (req.user && req.user.userId && !req.user.id) {
        req.user.id = req.user.userId;
      }
      req.currentUser = user;
      next();
    } catch (dbError) {
      next(dbError);
    }
  });
};

const authorizeRoles = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        status: 'fail',
        message: 'Bạn không có quyền truy cập vào tài nguyên này!'
      });
    }
    next();
  };
};

module.exports = {
  authenticateToken,
  authorizeRoles
};
