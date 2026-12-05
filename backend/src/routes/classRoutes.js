const express = require('express');
const router = express.Router();
const { getClasses, createClass, updateClass, deleteClass, deleteGrade, seedStandardGrades, configureGradeStructure, ensureMissingClasses } = require('../controllers/classController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.use(verifyToken);

router.get('/', getClasses);
router.post('/seed-grades', requireRole('super_admin'), seedStandardGrades);
router.post('/configure-structure', requireRole('super_admin'), configureGradeStructure);
router.post('/ensure-missing', requireRole('super_admin'), ensureMissingClasses);
router.post('/delete-grade', requireRole('super_admin'), deleteGrade);
router.post('/', requireRole('super_admin'), createClass);
router.put('/:id', requireRole('super_admin'), updateClass);
router.delete('/:id', requireRole('super_admin'), deleteClass);

module.exports = router;
