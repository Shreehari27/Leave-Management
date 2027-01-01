import { Request, Response } from 'express';
import { User, LeaveType, LeaveBalance, Holiday } from '../models';
import { sequelize } from '../config/database';

export const getUsers = async (_req: Request, res: Response) => {
  try {
    const users = await User.findAll({
      include: [{ model: User, as: 'manager', attributes: ['id', 'name', 'email'] }],
    });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch users.' });
  }
};

export const getLeaveTypes = async (_req: Request, res: Response) => {
  try {
    const types = await LeaveType.findAll();
    res.json(types);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch leave types.' });
  }
};

export const getHolidays = async (_req: Request, res: Response) => {
  try {
    const holidays = await Holiday.findAll({ order: [['date', 'ASC']] });
    res.json(holidays);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch holidays.' });
  }
};

export const getUserBalances = async (req: Request, res: Response) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const balances = await LeaveBalance.findAll({
      where: { user_id: req.params.userId, year },
      include: [{ model: LeaveType }],
    });
    res.json(balances);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch leave balances.' });
  }
};

export const createHoliday = async (req: Request, res: Response) => {
  try {
    const { name, date, region = 'India' } = req.body;
    if (!name || !date) {
      return res.status(400).json({ error: 'name and date (YYYY-MM-DD) are required.' });
    }
    const holiday = await Holiday.create({ name, date, region });
    return res.status(201).json(holiday);
  } catch (err: any) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'A holiday already exists on that date.' });
    }
    return res.status(500).json({ error: 'Failed to create holiday.' });
  }
};

export const updateHoliday = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const { name, date, region } = req.body;
    const holiday = await Holiday.findByPk(id);
    if (!holiday) {
      return res.status(404).json({ error: 'Holiday not found.' });
    }
    await holiday.update({
      name: name ?? holiday.getDataValue('name'),
      date: date ?? holiday.getDataValue('date'),
      region: region ?? holiday.getDataValue('region'),
    });
    return res.json(holiday);
  } catch (err: any) {
    if (err.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Another holiday already exists on that date.' });
    }
    return res.status(500).json({ error: 'Failed to update holiday.' });
  }
};

export const deleteHoliday = async (req: Request, res: Response) => {
  try {
    const id = req.params.id as string;
    const holiday = await Holiday.findByPk(id);
    if (!holiday) {
      return res.status(404).json({ error: 'Holiday not found.' });
    }
    await holiday.destroy();
    return res.json({ message: 'Holiday deleted.' });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to delete holiday.' });
  }
};

export const bulkUpsertHolidays = async (req: Request, res: Response) => {
  const { holidays } = req.body;

  if (!Array.isArray(holidays) || holidays.length === 0) {
    return res.status(400).json({ error: 'holidays must be a non-empty array.' });
  }

  // Normalize and validate rows
  const rows = holidays
    .map((h: any) => ({
      name: String(h.name || '').trim(),
      date: String(h.date || '').trim(),
      region: String(h.region || 'India').trim() || 'India',
    }))
    .filter((h) => h.name && /^\d{4}-\d{2}-\d{2}$/.test(h.date));

  if (rows.length === 0) {
    return res.status(400).json({
      error: 'No valid holidays found. Each row needs a name and date (YYYY-MM-DD).',
    });
  }

  const transaction = await sequelize.transaction();
  try {
    await Holiday.bulkCreate(rows, {
      updateOnDuplicate: ['name', 'region'],
      transaction,
    });
    await transaction.commit();

    const updated = await Holiday.findAll({ order: [['date', 'ASC']] });
    return res.status(200).json({
      message: `Saved ${rows.length} holiday(s).`,
      holidays: updated,
    });
  } catch (err: any) {
    await transaction.rollback();
    return res.status(500).json({ error: err.message || 'Failed to bulk save holidays.' });
  }
};

export const getTeamBalances = async (req: Request, res: Response) => {
  try {
    const year = Number(req.query.year) || new Date().getFullYear();
    const managerId = req.query.managerId as string | undefined;

    const userWhere: Record<string, unknown> = {};
    if (managerId) {
      userWhere.manager_id = managerId;
    }

    const users = await User.findAll({
      where: userWhere,
      attributes: ['id', 'name', 'email', 'role', 'department'],
      include: [
        {
          model: LeaveBalance,
          where: { year },
          required: false,
          include: [{ model: LeaveType, attributes: ['id', 'name'] }],
        },
      ],
      order: [['name', 'ASC']],
    });

    return res.json(users);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to fetch team balances.' });
  }
};
