import { Request, Response } from 'express';
import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { User, LeaveType, LeaveBalance, LeaveRequest, Holiday } from '../models';
import { calculateLeaveDays } from '../utils/dateUtils';
import { sendLeaveNotification } from '../utils/emailService';

export const getLeaveRequests = async (req: Request, res: Response) => {
    try {
        const where: Record<string, unknown> = {};
        if (req.query.userId) where.user_id = req.query.userId;
        if (req.query.status) where.status = req.query.status;

        const requests = await LeaveRequest.findAll({
            where,
            include: [
                { model: User, as: 'employee', attributes: ['id', 'name', 'email', 'department'] },
                { model: LeaveType, attributes: ['id', 'name', 'is_paid'] },
            ],
            order: [['created_at', 'DESC']],
        });

        res.json(requests);
    } catch (err) {
        res.status(500).json({ error: 'Failed to fetch leave requests.' });
    }
};

export const createLeaveRequest = async (req: Request, res: Response) => {
    const {
        user_id,
        leave_type_id,
        start_date,
        end_date,
        duration_type = 'full_day',
        reason,
        attachment_url,
    } = req.body;

    if (!user_id || !leave_type_id || !start_date || !end_date || !reason) {
        return res.status(400).json({ error: 'Missing required fields.' });
    }

    if (end_date < start_date) {
        return res.status(400).json({ error: 'end_date cannot be earlier than start_date.' });
    }

    const transaction = await sequelize.transaction();

    try {
        // 1. Validate leave type & attachment rule
        const leaveType = await LeaveType.findByPk(leave_type_id, { transaction });
        if (!leaveType) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Leave type not found.' });
        }
        if (leaveType.getDataValue('requires_attachment') && !attachment_url) {
            await transaction.rollback();
            return res.status(400).json({ error: `${leaveType.getDataValue('name')} requires an attachment URL.` });
        }

        // 2. Fetch holidays in the requested range and compute actual working days
        const holidays = await Holiday.findAll({
            where: { date: { [Op.between]: [start_date, end_date] } },
            transaction,
        });
        const holidaySet = new Set(holidays.map((h) => String(h.getDataValue('date'))));

        const totalDays = calculateLeaveDays(start_date, end_date, duration_type, holidaySet);
        if (totalDays <= 0) {
            await transaction.rollback();
            return res.status(400).json({ error: 'Selected date range contains only weekends or holidays.' });
        }

        // 3. Reject overlapping pending or approved requests
        const overlap = await LeaveRequest.findOne({
            where: {
                user_id,
                status: { [Op.in]: ['pending', 'approved'] },
                start_date: { [Op.lte]: end_date },
                end_date: { [Op.gte]: start_date },
            },
            transaction,
        });

        if (overlap) {
            await transaction.rollback();
            return res.status(409).json({
                error: 'You already have a pending or approved leave overlapping these dates.',
            });
        }

        // 4. Lock and validate leave balance (for paid leave types)
        const year = new Date(`${start_date}T00:00:00Z`).getUTCFullYear();
        if (leaveType.getDataValue('is_paid')) {
            const balance = await LeaveBalance.findOne({
                where: { user_id, leave_type_id, year },
                lock: transaction.LOCK.UPDATE,
                transaction,
            });

            if (!balance) {
                await transaction.rollback();
                return res.status(400).json({ error: `No leave balance found for year ${year}.` });
            }

            const allocated = Number(balance.getDataValue('allocated_days'));
            const used = Number(balance.getDataValue('used_days'));
            const pending = Number(balance.getDataValue('pending_days'));
            const available = allocated - used - pending;

            if (totalDays > available) {
                await transaction.rollback();
                return res.status(400).json({
                    error: `Insufficient balance. Requested ${totalDays} day(s), but only ${available} available.`,
                });
            }

            await balance.update({ pending_days: pending + totalDays }, { transaction });
        }

        // 5. Create the leave request
        const request = await LeaveRequest.create(
            {
                user_id,
                leave_type_id,
                start_date,
                end_date,
                duration_type,
                total_days: totalDays,
                reason,
                attachment_url: attachment_url || null,
                status: 'pending',
            },
            { transaction }
        );

        await transaction.commit();
        sendLeaveNotification({
            event: 'applied',
            employeeId: user_id,
            leaveTypeName: String(leaveType.getDataValue('name')),
            startDate: start_date,
            endDate: end_date,
            totalDays,
            reason,
        });
        return res.status(201).json(request);

        return res.status(201).json(request);
    } catch (err: any) {
        await transaction.rollback();
        return res.status(400).json({ error: err.message || 'Failed to submit leave request.' });
    }
};

// Approve a pending leave request
export const approveLeaveRequest = async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const { approver_id, approver_comment } = req.body;

    if (!approver_id || !approver_comment) {
        return res.status(400).json({ error: 'approver_id and approver_comment are required.' });
    }

    const transaction = await sequelize.transaction();

    try {
        const request = await LeaveRequest.findByPk(id, {
            lock: transaction.LOCK.UPDATE,
            transaction,
        });

        if (!request) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Leave request not found.' });
        }

        if (request.getDataValue('status') !== 'pending') {
            await transaction.rollback();
            return res.status(400).json({
                error: `Cannot approve a request that is already ${request.getDataValue('status')}.`,
            });
        }

        const leaveType = await LeaveType.findByPk(request.getDataValue('leave_type_id'), { transaction });
        const totalDays = Number(request.getDataValue('total_days'));
        const year = new Date(`${request.getDataValue('start_date')}T00:00:00Z`).getUTCFullYear();

        // Move days from pending_days -> used_days for paid leave
        if (leaveType?.getDataValue('is_paid')) {
            const balance = await LeaveBalance.findOne({
                where: {
                    user_id: request.getDataValue('user_id'),
                    leave_type_id: request.getDataValue('leave_type_id'),
                    year,
                },
                lock: transaction.LOCK.UPDATE,
                transaction,
            });

            if (!balance) {
                await transaction.rollback();
                return res.status(400).json({ error: `No leave balance found for year ${year}.` });
            }

            const pending = Number(balance.getDataValue('pending_days'));
            const used = Number(balance.getDataValue('used_days'));

            await balance.update(
                {
                    pending_days: Math.max(0, pending - totalDays),
                    used_days: used + totalDays,
                },
                { transaction }
            );
        }

        await request.update(
            {
                status: 'approved',
                approver_id,
                approver_comment,
            },
            { transaction }
        );

        await transaction.commit();
        sendLeaveNotification({
            event: 'approved',
            employeeId: String(request.getDataValue('user_id')),
            leaveTypeName: String(leaveType?.getDataValue('name') || 'Leave'),
            startDate: String(request.getDataValue('start_date')),
            endDate: String(request.getDataValue('end_date')),
            totalDays,
            reason: String(request.getDataValue('reason')),
            approverComment: approver_comment,
        });
        return res.json(request);

        return res.json(request);
    } catch (err: any) {
        await transaction.rollback();
        return res.status(500).json({ error: err.message || 'Failed to approve leave request.' });
    }
};

// Reject a pending leave request
export const rejectLeaveRequest = async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const { approver_id, approver_comment } = req.body;

    if (!approver_id || !approver_comment) {
        return res.status(400).json({ error: 'approver_id and approver_comment are required.' });
    }

    const transaction = await sequelize.transaction();

    try {
        const request = await LeaveRequest.findByPk(id, {
            lock: transaction.LOCK.UPDATE,
            transaction,
        });

        if (!request) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Leave request not found.' });
        }

        if (request.getDataValue('status') !== 'pending') {
            await transaction.rollback();
            return res.status(400).json({
                error: `Cannot reject a request that is already ${request.getDataValue('status')}.`,
            });
        }

        const leaveType = await LeaveType.findByPk(request.getDataValue('leave_type_id'), { transaction });
        const totalDays = Number(request.getDataValue('total_days'));
        const year = new Date(`${request.getDataValue('start_date')}T00:00:00Z`).getUTCFullYear();

        // Release locked pending_days back to available
        if (leaveType?.getDataValue('is_paid')) {
            const balance = await LeaveBalance.findOne({
                where: {
                    user_id: request.getDataValue('user_id'),
                    leave_type_id: request.getDataValue('leave_type_id'),
                    year,
                },
                lock: transaction.LOCK.UPDATE,
                transaction,
            });

            if (balance) {
                const pending = Number(balance.getDataValue('pending_days'));
                await balance.update({ pending_days: Math.max(0, pending - totalDays) }, { transaction });
            }
        }

        await request.update(
            {
                status: 'rejected',
                approver_id,
                approver_comment,
            },
            { transaction }
        );

        await transaction.commit();
        sendLeaveNotification({
            event: 'rejected',
            employeeId: String(request.getDataValue('user_id')),
            leaveTypeName: String(leaveType?.getDataValue('name') || 'Leave'),
            startDate: String(request.getDataValue('start_date')),
            endDate: String(request.getDataValue('end_date')),
            totalDays,
            reason: String(request.getDataValue('reason')),
            approverComment: approver_comment,
        });
        return res.json(request);

        return res.json(request);
    } catch (err: any) {
        await transaction.rollback();
        return res.status(500).json({ error: err.message || 'Failed to reject leave request.' });
    }
};

// Cancel a pending or approved leave request
export const cancelLeaveRequest = async (req: Request, res: Response) => {
    const id = req.params.id as string;
    const transaction = await sequelize.transaction();

    try {
        const request = await LeaveRequest.findByPk(id, {
            lock: transaction.LOCK.UPDATE,
            transaction,
        });

        if (!request) {
            await transaction.rollback();
            return res.status(404).json({ error: 'Leave request not found.' });
        }

        const currentStatus = request.getDataValue('status');
        if (currentStatus === 'rejected' || currentStatus === 'cancelled') {
            await transaction.rollback();
            return res.status(400).json({
                error: `Cannot cancel a request that is already ${currentStatus}.`,
            });
        }

        const leaveType = await LeaveType.findByPk(request.getDataValue('leave_type_id'), { transaction });
        const totalDays = Number(request.getDataValue('total_days'));
        const year = new Date(`${request.getDataValue('start_date')}T00:00:00Z`).getUTCFullYear();

        // Credit back pending_days (if pending) or used_days (if approved)
        if (leaveType?.getDataValue('is_paid')) {
            const balance = await LeaveBalance.findOne({
                where: {
                    user_id: request.getDataValue('user_id'),
                    leave_type_id: request.getDataValue('leave_type_id'),
                    year,
                },
                lock: transaction.LOCK.UPDATE,
                transaction,
            });

            if (balance) {
                if (currentStatus === 'pending') {
                    const pending = Number(balance.getDataValue('pending_days'));
                    await balance.update({ pending_days: Math.max(0, pending - totalDays) }, { transaction });
                } else if (currentStatus === 'approved') {
                    const used = Number(balance.getDataValue('used_days'));
                    await balance.update({ used_days: Math.max(0, used - totalDays) }, { transaction });
                }
            }
        }

        await request.update({ status: 'cancelled' }, { transaction });

        await transaction.commit();
        return res.json(request);
    } catch (err: any) {
        await transaction.rollback();
        return res.status(500).json({ error: err.message || 'Failed to cancel leave request.' });
    }
};

// Get team overlap calendar for a given month (YYYY-MM)
export const getTeamCalendar = async (req: Request, res: Response) => {
    try {
        const managerId = req.query.managerId as string | undefined;
        const monthParam = (req.query.month as string) || new Date().toISOString().slice(0, 7);

        if (!/^\d{4}-\d{2}$/.test(monthParam)) {
            return res.status(400).json({ error: 'month must be in YYYY-MM format.' });
        }

        const [yearStr, monthStr] = monthParam.split('-');
        const year = Number(yearStr);
        const month = Number(monthStr); // 1-12
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const monthStart = `${monthParam}-01`;
        const monthEnd = `${monthParam}-${String(lastDay).padStart(2, '0')}`;

        // If managerId is provided, include their direct reports (plus the manager); otherwise all users
        const userWhere = managerId
            ? { [Op.or]: [{ manager_id: managerId }, { id: managerId }] }
            : {};

        const team = await User.findAll({
            where: userWhere,
            attributes: ['id', 'name', 'email', 'role', 'department'],
            order: [['name', 'ASC']],
        });

        const teamIds = team.map((u) => u.getDataValue('id') as string);

        const [leaves, holidays] = await Promise.all([
            teamIds.length > 0
                ? LeaveRequest.findAll({
                    where: {
                        user_id: { [Op.in]: teamIds },
                        status: { [Op.in]: ['pending', 'approved'] },
                        start_date: { [Op.lte]: monthEnd },
                        end_date: { [Op.gte]: monthStart },
                    },
                    include: [{ model: LeaveType, attributes: ['id', 'name', 'is_paid'] }],
                })
                : Promise.resolve([]),
            Holiday.findAll({
                where: { date: { [Op.between]: [monthStart, monthEnd] } },
                order: [['date', 'ASC']],
            }),
        ]);

        return res.json({
            month: monthParam,
            daysInMonth: lastDay,
            team,
            leaves,
            holidays,
        });
    } catch (err: any) {
        return res.status(500).json({ error: err.message || 'Failed to load team calendar.' });
    }
};
