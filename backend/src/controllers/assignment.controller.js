/**
 * Assignment Controller
 */

const Assignment = require('../models/Assignment');
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const notificationService = require('../services/notification.service');
const { successResponse, errorResponse, paginatedResponse } = require('../utils/apiResponse');

const createAssignment = async (req, res) => {
  try {
    const { title, description, subject, dueDate, targetAudience, maxMarks } = req.body;
    const assignment = await Assignment.create({
      title, description, subject,
      dueDate: new Date(dueDate),
      targetAudience: targetAudience || { type: 'all' },
      maxMarks: maxMarks || 100,
      createdBy: req.user._id,
    });
    const userFilter = { role: 'student', isActive: true };
    if (targetAudience?.className) userFilter.className = targetAudience.className;
    const targetUsers = await User.find(userFilter).select('_id fcmToken').lean();
    await notificationService.notifyUsers({
      users: targetUsers,
      title: `New Assignment: ${title}`,
      body: `Due: ${new Date(dueDate).toLocaleDateString()}`,
      type: 'assignment', assignmentId: assignment._id, priority: 'important',
      data: { assignmentId: assignment._id.toString(), type: 'assignment' },
    });
    await ActivityLog.create({ userId: req.user._id, action: 'CREATE_ASSIGNMENT', metadata: { assignmentId: assignment._id } });
    await assignment.populate('createdBy', 'name email');
    return successResponse(res, assignment, 'Assignment created', 201);
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const getAssignments = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const user = req.user;
    const filter = { isActive: true };
    if (user.role === 'student') {
      filter.$or = [
        { 'targetAudience.type': 'all' },
        { 'targetAudience.type': 'class', 'targetAudience.className': user.className },
        { 'targetAudience.type': 'department', 'targetAudience.department': user.department },
      ];
    } else if (user.role === 'teacher') {
      filter.createdBy = user._id;
    }
    const skip = (parseInt(page) - 1) * parseInt(limit);
    const [assignments, total] = await Promise.all([
      Assignment.find(filter).populate('createdBy', 'name email avatarUrl').sort({ dueDate: 1 }).skip(skip).limit(parseInt(limit)),
      Assignment.countDocuments(filter),
    ]);
    let enriched = assignments;
    if (user.role === 'student') {
      enriched = assignments.map((a) => {
        const aObj = a.toObject();
        aObj.isCompleted = a.completedBy.some((c) => c.userId?.toString() === user._id.toString());
        return aObj;
      });
    }
    return paginatedResponse(res, enriched, total, page, limit);
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const getAssignmentById = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id)
      .populate('createdBy', 'name email avatarUrl')
      .populate('completedBy.userId', 'name email');
    if (!assignment) return errorResponse(res, 'Assignment not found', 404);
    return successResponse(res, assignment, 'Assignment retrieved');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const markComplete = async (req, res) => {
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) return errorResponse(res, 'Assignment not found', 404);
    const alreadyDone = assignment.completedBy.some((c) => c.userId?.toString() === req.user._id.toString());
    if (alreadyDone) return errorResponse(res, 'Already marked complete', 400);
    assignment.completedBy.push({ userId: req.user._id, note: req.body.note });
    await assignment.save();
    await ActivityLog.create({ userId: req.user._id, action: 'COMPLETE_ASSIGNMENT', metadata: { assignmentId: assignment._id } });
    return successResponse(res, {}, 'Marked as completed');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const updateAssignment = async (req, res) => {
  try {
    const assignment = await Assignment.findOne({ _id: req.params.id, createdBy: req.user._id });
    if (!assignment) return errorResponse(res, 'Not found or unauthorized', 404);
    ['title', 'description', 'subject', 'dueDate', 'maxMarks', 'targetAudience'].forEach((key) => {
      if (req.body[key] !== undefined) assignment[key] = req.body[key];
    });
    await assignment.save();
    return successResponse(res, assignment, 'Assignment updated');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

const deleteAssignment = async (req, res) => {
  try {
    const filter = req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, createdBy: req.user._id };
    const assignment = await Assignment.findOneAndDelete(filter);
    if (!assignment) return errorResponse(res, 'Not found or unauthorized', 404);
    await ActivityLog.create({ userId: req.user._id, action: 'DELETE_ASSIGNMENT', metadata: { assignmentId: req.params.id } });
    return successResponse(res, {}, 'Assignment deleted');
  } catch (error) {
    return errorResponse(res, error.message, 500);
  }
};

module.exports = { createAssignment, getAssignments, getAssignmentById, markComplete, updateAssignment, deleteAssignment };
