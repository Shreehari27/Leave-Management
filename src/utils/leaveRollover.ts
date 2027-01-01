import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { LeaveBalance, LeaveRequest, LeaveType } from '../models';

/**
 * Ensures the given user has leave_balances rows for targetYear.
 * Runs the reset once per user per year transition (only when targetYear row is missing).
 * - Casual Leave: zeroes out prior unused/pending days, cancels stale pending requests,
 *   and initializes targetYear with default_annual_quota (12.0), used 0, pending 0.
 * - Other leave types: applies default_annual_quota + carry_forward_limit from leave_types.
 */
export async function ensureAnnualBalances(userId: string, targetYear: number) {
  const leaveTypes = await LeaveType.findAll();

  for (const lt of leaveTypes) {
    const leaveTypeId = lt.getDataValue('id') as string;
    const name = lt.getDataValue('name') as string;
    const quota = Number(lt.getDataValue('default_annual_quota') ?? 0);
    const carryLimit = Number(lt.getDataValue('carry_forward_limit') ?? 0);

    const existing = await LeaveBalance.findOne({
      where: { user_id: userId, leave_type_id: leaveTypeId, year: targetYear },
    });
    if (existing) continue;

    if (name === 'Casual Leave') {
      await sequelize.transaction(async (t) => {
        await LeaveBalance.update(
          {
            allocated_days: sequelize.literal('COALESCE(used_days, 0)'),
            pending_days: 0,
          },
          {
            where: {
              user_id: userId,
              leave_type_id: leaveTypeId,
              year: { [Op.lt]: targetYear },
            },
            transaction: t,
          }
        );

        await LeaveRequest.update(
          { status: 'cancelled' },
          {
            where: {
              user_id: userId,
              leave_type_id: leaveTypeId,
              status: 'pending',
              start_date: { [Op.lt]: `${targetYear}-01-01` },
            },
            transaction: t,
          }
        );

        await LeaveBalance.findOrCreate({
          where: { user_id: userId, leave_type_id: leaveTypeId, year: targetYear },
          defaults: {
            user_id: userId,
            leave_type_id: leaveTypeId,
            year: targetYear,
            allocated_days: quota,
            used_days: 0,
            pending_days: 0,
          },
          transaction: t,
        });
      });
      continue;
    }

    let allocated = quota;
    if (carryLimit > 0) {
      const prev = await LeaveBalance.findOne({
        where: { user_id: userId, leave_type_id: leaveTypeId, year: targetYear - 1 },
      });
      if (prev) {
        const prevRemaining = Math.max(
          Number(prev.getDataValue('allocated_days') ?? 0) -
            Number(prev.getDataValue('used_days') ?? 0),
          0
        );
        allocated = quota + Math.min(prevRemaining, carryLimit);
      }
    }

    await LeaveBalance.findOrCreate({
      where: { user_id: userId, leave_type_id: leaveTypeId, year: targetYear },
      defaults: {
        user_id: userId,
        leave_type_id: leaveTypeId,
        year: targetYear,
        allocated_days: allocated,
        used_days: 0,
        pending_days: 0,
      },
    });
  }
}
