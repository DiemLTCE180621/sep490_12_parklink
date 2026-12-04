const express = require('express');
const multer = require('multer');
const router = express.Router();
const inspectorController = require('../controllers/inspectorController');
const { authenticateToken, authorizeRoles } = require('../middlewares/authMiddleware');

/**
 * Middleware: Chỉ FIELD_INSPECTOR mới có quyền truy cập
 */
router.use(authenticateToken, authorizeRoles('FIELD_INSPECTOR'));

/**
 * Lấy danh sách bãi đỗ xe đang chờ khảo sát
 */
router.get('/facilities/preparing', inspectorController.getPreparingFacilities);

/**
 * Lấy chi tiết bãi đỗ xe cần khảo sát
 */
router.get('/facilities/:id', inspectorController.getFacilityDetails);
router.get('/registrations/:id', inspectorController.getFacilityDetails);
router.get('/facilities/:id/id-card-image', inspectorController.getRegistrationIdCardImage);

/**
 * Submit kết quả khảo sát
 */
const uploadIdCard = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, fields: 15, fieldSize: 1024 },
}).single('idCardImage');

router.put('/facilities/:id/inspect', (req, res, next) => {
  uploadIdCard(req, res, (error) => {
    if (error) {
      const message = error.code === 'LIMIT_FILE_SIZE'
        ? 'Ảnh CCCD phải có dung lượng tối đa 5 MB.'
        : 'Dữ liệu báo cáo khảo sát không hợp lệ.';
      return res.status(400).json({ status: 'fail', message });
    }
    next();
  });
}, inspectorController.submitInspection);

router.put('/facilities/:id/reject', inspectorController.rejectInspection);

module.exports = router;
