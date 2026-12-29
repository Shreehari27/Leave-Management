import { Request, Response } from 'express';
import { sequelize } from '../config/database';
import { User, LeaveType, LeaveBalance, CompOffRequest } from '../models';
import { sendCompOffNotification } from '../utils/emailService';

export const getCompOffRequests = async (req: Request, res: Response) => {
  try {
    const where: Record<string, unknown> = {};
    if (req.query.userId) where.user_id = req.query.userId;
    if (req.query.status) where.status = req.query.status;

    const requests = await CompOffRequest.findAll({
      where,
      include: [{ model: User, as: 'employee', attributes: ['id', 'name', 'email', 'department'] }],
      order: [['createdAt', 'DESC']],
    });
    return res.json(requests);
  } catch {
    return res.status(500).json({ error: 'Failed to fetch comp off requests.' });
  }
};

export const createCompOffRequest = async (req: Request, res: Response) => {
  const { user_id, work_date, days = 1.0, reason } = req.body;
  if (!user_id || !work_date || !reason) {
    return res.status(400).json({ error: 'user_id, work_date, and reason are required.' });
  }

  try {
    const existing = await CompOffRequest.findOne({ where: { user_id, work_date } });
    if (existing) {
      return res.status(409).json({ error: 'You already submitted a Comp Off request for this date.' });
    }

    const request = await CompOffRequest.create({
      user_id,
      work_date,
      days: Number(days),
      reason,
      status: 'pending',
    });

    sendCompOffNotification({
      event: 'applied',
      employeeId: user_id,
      workDate: work_date,
      days: Number(days),
      reason,
    });

    return res.status(201).json(request);
  } catch (err: any) {
    return res.status(400).json({ error: err.message || 'Failed to submit comp off request.' });
  }
};

export const approveCompOffRequest = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { approver_id, approver_comment } = req.body;
  if (!approver_id || !approver_comment) {
    return res.status(400).json({ error: 'approver_id and approver_comment are required.' });
  }

  const transaction = await sequelize.transaction();
  try {
    const request = await CompOffRequest.findByPk(id, {
      lock: transaction.LOCK.UPDATE,
      transaction,
    });
    if (!request) {
      await transaction.rollback();
      return res.status(404).json({ error: 'Comp off request not found.' });
    }
    if (request.getDataValue('status') !== 'pending') {
      await transaction.rollback();
      return res.status(400).json({ error: `Request is already ${request.getDataValue('status')}.` });
    }

    const [compOffType] = await LeaveType.findOrCreate({
      where: { name: 'Comp Off' },
      defaults: { default_annual_quota: 0, carry_forward_limit: 0, requires_attachment: false, is_paid: true },
      transaction,
    });

    const userId = String(request.getDataValue('user_id'));
    const workDate = String(request.getDataValue('work_date'));
    const days = Number(request.getDataValue('days'));
    const year = new Date(`${workDate}T00:00:00Z`).getUTCFullYear();

    const [balance] = await LeaveBalance.findOrCreate({
      where: { user_id: userId, leave_type_id: compOffType.getDataValue('id'), year },
      defaults: { allocated_days: 0, used_days: 0, pending_days: 0 },
      lock: transaction.LOCK.UPDATE,
      transaction,
    });

    const currentAllocated = Number(balance.getDataValue('allocated_days'));
    await balance.update({ allocated_days: currentAllocated + days }, { transaction });

    await request.update({ status: 'approved', approver_id, approver_comment }, { transaction });
    await transaction.commit();

    sendCompOffNotification({
      event: 'approved',
      employeeId: userId,
      workDate,
      days,
      reason: String(request.getDataValue('reason')),
      approverComment: approver_comment,
    });

    return res.json(request);
  } catch (err: any) {
    await transaction.rollback();
    return res.status(500).json({ error: err.message || 'Failed to approve comp off.' });
  }
};

export const rejectCompOffRequest = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { approver_id, approver_comment } = req.body;
  if (!approver_id || !approver_comment) {
    return res.status(400).json({ error: 'approver_id and approver_comment are required.' });
  }

  try {
    const request = await CompOffRequest.findByPk(id);
    if (!request) return res.status(404).json({ error: 'Comp off request not found.' });
    if (request.getDataValue('status') !== 'pending') {
      return res.status(400).json({ error: `Request is already ${request.getDataValue('status')}.` });
    }

    await request.update({ status: 'rejected', approver_id, approver_comment });

    sendCompOffNotification({
      event: 'rejected',
      employeeId: String(request.getDataValue('user_id')),
      workDate: String(request.getDataValue('work_date')),
      days: Number(request.getDataValue('days')),
      reason: String(request.getDataValue('reason')),
      approverComment: approver_comment,
    });

    return res.json(request);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to reject comp off.' });
  }
};
