/**
 * Authentication Controller
 */

const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const { generateTokenPair, verifyRefreshToken } = require('../utils/jwt');
const { successResponse, errorResponse } = require('../utils/apiResponse');

// ─── Login ────────────────────────────────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { email, password, fcmToken } = req.body;

    // Find user and include passwordHash (normally excluded)
    const user = await User.findOne({ email, isActive: true }).select('+passwordHash');
    if (!user) {
      return errorResponse(res, 'Invalid email or password', 401);
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return errorResponse(res, 'Invalid email or password', 401);
    }

    // Generate tokens
    const { accessToken, refreshToken } = generateTokenPair(user);

    // Update user's refresh token and FCM token
    await User.findByIdAndUpdate(user._id, {
      refreshToken,
      fcmToken: fcmToken || user.fcmToken,
      lastLogin: new Date(),
    });

    // Log activity
    await ActivityLog.create({
      userId: user._id,
      action: 'LOGIN',
      metadata: { email: user.email },
      ipAddress: req.ip,
      userAgent: req.get('User-Agent'),
    });

    return successResponse(res, {
      accessToken,
      refreshToken,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
        className: user.className,
        section: user.section,
        avatarUrl: user.avatarUrl,
        profileImage: user.profileImage,
      },
    }, 'Login successful');

  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

// ─── Refresh Token ────────────────────────────────────────────────────────────
const refreshToken = async (req, res) => {
  try {
    const { refreshToken: token } = req.body;
    if (!token) return errorResponse(res, 'Refresh token required', 400);

    const decoded = verifyRefreshToken(token);
    const user = await User.findOne({ _id: decoded.id, isActive: true }).select('+refreshToken');

    if (!user || user.refreshToken !== token) {
      return errorResponse(res, 'Invalid or expired refresh token', 401);
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(user);
    await User.findByIdAndUpdate(user._id, { refreshToken: newRefreshToken });

    return successResponse(res, { accessToken, refreshToken: newRefreshToken }, 'Token refreshed');
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return errorResponse(res, 'Refresh token expired. Please login again.', 401);
    }
    return errorResponse(res, 'Token refresh failed', 500);
  }
};

// ─── Logout ───────────────────────────────────────────────────────────────────
const logout = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, {
      refreshToken: null,
      fcmToken: null,
    });

    await ActivityLog.create({
      userId: req.user._id,
      action: 'LOGOUT',
      ipAddress: req.ip,
    });

    return successResponse(res, {}, 'Logged out successfully');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

// ─── Forgot Password (stub - requires email service) ─────────────────────────
const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findOne({ email, isActive: true });

    // Always return success to prevent email enumeration
    return successResponse(
      res,
      {},
      'If an account with that email exists, a password reset link has been sent.'
    );
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

module.exports = { login, refreshToken, logout, forgotPassword };
