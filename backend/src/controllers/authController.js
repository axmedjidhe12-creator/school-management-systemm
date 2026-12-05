const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

const USER_SELECT_QUERY = `
  SELECT u.id, u.school_id, u.full_name, u.email, u.password_hash, u.role,
         u.avatar_url, u.subject, u.assigned_classes, u.teacher_code,
         s.school_name, s.phone AS school_phone, s.logo_url AS school_logo,
         s.theme_color AS school_theme_color, s.motto AS school_motto,
         st.id AS student_id, st.class_id, st.admission_no,
         c.class_name
  FROM users u
  JOIN schools s ON s.id = u.school_id
  LEFT JOIN students st ON st.user_id = u.id AND st.deleted_at IS NULL
  LEFT JOIN classes c ON c.id = st.class_id AND c.deleted_at IS NULL
`;

const buildAuthResponse = (user, message) => {
  const payload = {
    id: user.id,
    school_id: user.school_id,
    role: user.role
  };

  const token = jwt.sign(payload, process.env.JWT_SECRET || 'fallback_secret', {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  });

  return {
    success: true,
    message,
    token,
    user: {
      id: user.id,
      school_id: user.school_id,
      school_name: user.school_name,
      school_logo: user.school_logo || null,
      school_theme_color: user.school_theme_color || '#2563eb',
      school_motto: user.school_motto || 'Excellence in Education',
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      avatar_url: user.avatar_url || null,
      subject: user.subject || null,
      assigned_classes: user.assigned_classes || null,
      teacher_code: user.teacher_code || null,
      student_id: user.student_id || null,
      class_id: user.class_id || null,
      class_name: user.class_name || null,
      admission_no: user.admission_no || null
    }
  };
};

// POST /api/auth/login
const login = async (req, res, next) => {
  try {
    const rawIdentifier = req.body.identifier ?? req.body.email;
    const password = req.body.password ? String(req.body.password) : '';

    if (!rawIdentifier || !String(rawIdentifier).trim()) {
      return res.status(400).json({ success: false, message: 'Email, Admission No, or Teacher ID is required.' });
    }

    const identifier = String(rawIdentifier).trim();

    const [users] = await pool.query(
      `${USER_SELECT_QUERY}
       WHERE (
         LOWER(TRIM(u.email)) = LOWER(?)
         OR (u.role = 'student' AND LOWER(TRIM(st.admission_no)) = LOWER(?))
         OR (u.role = 'teacher' AND TRIM(u.teacher_code) = ?)
       )
         AND u.deleted_at IS NULL
         AND s.deleted_at IS NULL`,
      [identifier, identifier, identifier]
    );

    if (users.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. Please check your Email / ID and password.' });
    }

    // Student passwordless login via Admission No
    const studentByAdmission = users.find(
      (u) => u.role === 'student' && u.admission_no && u.admission_no.toLowerCase() === identifier.toLowerCase()
    );
    if (studentByAdmission && !password.trim()) {
      return res.json(buildAuthResponse(studentByAdmission, 'Student login successful'));
    }

    if (!password) {
      return res.status(400).json({ success: false, message: 'Password is required for this account.' });
    }

    let matchedUser = null;
    for (const candidate of users) {
      const isMatch = await bcrypt.compare(password, candidate.password_hash);
      if (isMatch) {
        matchedUser = candidate;
        break;
      }
    }

    if (!matchedUser) {
      return res.status(401).json({ success: false, message: 'Invalid email, ID, or password.' });
    }

    res.json(buildAuthResponse(matchedUser, 'Login successful'));
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/biometric
const biometricLogin = async (req, res, next) => {
  try {
    const rawIdentifier = req.body.identifier ?? req.body.email;

    if (!rawIdentifier) {
      return res.status(400).json({ success: false, message: 'Email or Admission No is required for biometric login.' });
    }

    const identifier = String(rawIdentifier).trim();

    const [users] = await pool.query(
      `${USER_SELECT_QUERY}
       WHERE (LOWER(u.email) = LOWER(?) OR (u.role = 'student' AND LOWER(st.admission_no) = LOWER(?)))
         AND u.deleted_at IS NULL
         AND s.deleted_at IS NULL`,
      [identifier, identifier]
    );

    if (users.length === 0) {
      return res.status(404).json({ success: false, message: 'No active account found for this biometric profile.' });
    }

    res.json(buildAuthResponse(users[0], 'Biometric authorization verified successfully'));
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/profile
const getProfile = async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.school_id, u.full_name, u.email, u.phone, u.role,
              u.avatar_url, u.subject, u.assigned_classes, u.teacher_code,
              s.school_name, s.logo_url AS school_logo,
              s.theme_color AS school_theme_color, s.motto AS school_motto,
              st.id AS student_id, st.class_id, st.admission_no,
              c.class_name
       FROM users u
       JOIN schools s ON s.id = u.school_id
       LEFT JOIN students st ON st.user_id = u.id AND st.deleted_at IS NULL
       LEFT JOIN classes c ON c.id = st.class_id AND c.deleted_at IS NULL
       WHERE u.id = ? AND u.deleted_at IS NULL`,
      [req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    res.json({
      success: true,
      user: rows[0]
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/change-password
const changePassword = async (req, res, next) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ success: false, message: 'current_password and new_password are required.' });
    }
    if (new_password.length < 6) {
      return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
    }

    const [[user]] = await pool.query(
      'SELECT id, password_hash FROM users WHERE id = ? AND deleted_at IS NULL',
      [req.user.id]
    );
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

    const isMatch = await bcrypt.compare(current_password, user.password_hash);
    if (!isMatch) return res.status(401).json({ success: false, message: 'Current password is incorrect.' });

    const hash = await bcrypt.hash(new_password, 10);
    await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
    res.json({ success: true, message: 'Password changed successfully.' });
  } catch (error) {
    next(error);
  }
};

// PUT /api/auth/profile-photo
const updateProfilePhoto = async (req, res, next) => {
  try {
    const { avatar_url } = req.body;
    const cleanAvatar = avatar_url && String(avatar_url).trim() ? String(avatar_url).trim() : null;

    await pool.query(
      'UPDATE users SET avatar_url = ? WHERE id = ? AND deleted_at IS NULL',
      [cleanAvatar, req.user.id]
    );

    res.json({
      success: true,
      avatar_url: cleanAvatar,
      message: cleanAvatar ? 'Profile picture updated successfully.' : 'Profile picture reset to default.'
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  login,
  biometricLogin,
  getProfile,
  changePassword,
  updateProfilePhoto
};
