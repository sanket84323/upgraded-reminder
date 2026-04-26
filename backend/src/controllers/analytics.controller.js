/**
 * Analytics Controller (Admin)
 */

const User = require('../models/User');
const Reminder = require('../models/Reminder');
const Assignment = require('../models/Assignment');
const Notification = require('../models/Notification');
const ActivityLog = require('../models/ActivityLog');
const { successResponse, errorResponse } = require('../utils/apiResponse');

const getAnalytics = async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const since = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000);

    const [userGrowth, remindersByPriority, notificationReadRate, topActiveTeachers, activityByDay] = await Promise.all([
      User.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      Reminder.aggregate([
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Notification.aggregate([
        { $group: { _id: '$readStatus', count: { $sum: 1 } } },
      ]),
      ActivityLog.aggregate([
        { $match: { action: 'CREATE_REMINDER', createdAt: { $gte: since } } },
        { $group: { _id: '$userId', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 5 },
        { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
        { $unwind: '$user' },
        { $project: { name: '$user.name', email: '$user.email', count: 1 } },
      ]),
      ActivityLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
    ]);

    return successResponse(res, {
      userGrowth,
      remindersByPriority,
      notificationReadRate,
      topActiveTeachers,
      activityByDay,
    }, 'Analytics retrieved');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const getStudentAnalytics = async (req, res) => {
  try {
    const { id } = req.params;
    const student = await User.findById(id).populate('department', 'name');
    if (!student) return errorResponse(res, 'Student not found', 404);

    // Get assignments for student's class/section
    const studentAssignments = await Assignment.find({
      $or: [
        { 'targetAudience.type': 'all' },
        { 'targetAudience.type': 'department', 'targetAudience.department': student.department },
        { 'targetAudience.type': 'class', 'targetAudience.className': student.className },
        { 'targetAudience.type': 'section', 'targetAudience.className': student.className, 'targetAudience.section': student.section }
      ]
    }).populate('createdBy', 'name').sort({ dueDate: -1 });

    // Stats
    const totalAssignments = studentAssignments.length;
    const submittedAssignments = studentAssignments.filter(a => 
      a.completedBy.some(c => c.userId.toString() === id)
    );
    const submittedCount = submittedAssignments.length;
    const pendingCount = totalAssignments - submittedCount;

    // Notifications stats
    const totalNotifications = await Notification.countDocuments({ userId: id });
    const readNotifications = await Notification.countDocuments({ userId: id, readStatus: true });
    const readRate = totalNotifications > 0 ? Math.round((readNotifications / totalNotifications) * 100) : 0;

    // Map assignments with status for frontend
    const assignmentsList = studentAssignments.map(a => {
      const submission = a.completedBy.find(c => c.userId.toString() === id);
      
      let status = 'missing';
      if (submission) {
        status = 'approved'; // Using 'approved' as default success status for simplicity
      } else if (new Date(a.dueDate) > new Date()) {
        status = 'submitted'; // In this app, we treat "to do" as "submitted" for UI purposes if it's pending? 
        // Actually the UI uses: approved (green), submitted (yellow), missing (red)
        // Let's use: submission exists -> approved, else if overdue -> missing, else -> submitted (pending)
        status = 'submitted'; 
      } else {
        status = 'missing';
      }

      return {
        _id: a._id,
        title: a.title,
        dueDate: a.dueDate,
        teacher: a.createdBy?.name || 'Unknown',
        status: status,
        submissionNote: submission?.note || ''
      };
    });

    return successResponse(res, {
      student,
      stats: {
        totalAssignments,
        submitted: submittedCount,
        pending: pendingCount,
        readNotifications,
        totalNotifications,
        readRate
      },
      assignments: assignmentsList
    }, 'Student analytics retrieved');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

module.exports = { getAnalytics, getStudentAnalytics };
