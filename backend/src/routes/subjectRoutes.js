const express = require('express');
const router = express.Router();
const { getSubjects, createSubject, updateSubject, deleteSubject } = require('../controllers/subjectController');
const { verifyToken, requireRole } = require('../middleware/auth');

router.use(verifyToken);

router.get('/', getSubjects);
router.post('/', requireRole('super_admin'), createSubject);
router.put('/:id', requireRole('super_admin'), updateSubject);
router.delete('/:id', requireRole('super_admin'), deleteSubject);

module.exports = router;
