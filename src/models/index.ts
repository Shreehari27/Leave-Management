import { DataTypes, Model } from 'sequelize';
import { sequelize } from '../config/database';


export class User extends Model {}
User.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, unique: true, allowNull: false },
    role: {
      type: DataTypes.ENUM('employee', 'manager', 'admin'),
      defaultValue: 'employee',
      allowNull: false,
    },
    manager_id: { type: DataTypes.UUID, allowNull: true },
    department: { type: DataTypes.STRING, allowNull: true },
    joined_at: { type: DataTypes.DATEONLY, defaultValue: DataTypes.NOW },
  },
  { sequelize, tableName: 'users', underscored: true }
);

export class LeaveType extends Model {}
LeaveType.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, unique: true, allowNull: false },
    default_annual_quota: { type: DataTypes.DECIMAL(5, 1), defaultValue: 0 },
    carry_forward_limit: { type: DataTypes.DECIMAL(5, 1), defaultValue: 0 },
    requires_attachment: { type: DataTypes.BOOLEAN, defaultValue: false },
    is_paid: { type: DataTypes.BOOLEAN, defaultValue: true },
  },
  { sequelize, tableName: 'leave_types', underscored: true }
);

export class LeaveBalance extends Model {}
LeaveBalance.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    leave_type_id: { type: DataTypes.UUID, allowNull: false },
    year: { type: DataTypes.INTEGER, allowNull: false },
    allocated_days: { type: DataTypes.DECIMAL(5, 1), defaultValue: 0 },
    used_days: { type: DataTypes.DECIMAL(5, 1), defaultValue: 0 },
    pending_days: { type: DataTypes.DECIMAL(5, 1), defaultValue: 0 },
  },
  {
    sequelize,
    tableName: 'leave_balances',
    underscored: true,
    indexes: [{ unique: true, fields: ['user_id', 'leave_type_id', 'year'] }],
  }
);

export class LeaveRequest extends Model {}
LeaveRequest.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    user_id: { type: DataTypes.UUID, allowNull: false },
    leave_type_id: { type: DataTypes.UUID, allowNull: false },
    start_date: { type: DataTypes.DATEONLY, allowNull: false },
    end_date: { type: DataTypes.DATEONLY, allowNull: false },
    duration_type: {
      type: DataTypes.ENUM('full_day', 'first_half', 'second_half'),
      defaultValue: 'full_day',
    },
    total_days: { type: DataTypes.DECIMAL(4, 1), allowNull: false },
    reason: { type: DataTypes.TEXT, allowNull: false },
    attachment_url: { type: DataTypes.TEXT, allowNull: true },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected', 'cancelled'),
      defaultValue: 'pending',
    },
    approver_id: { type: DataTypes.UUID, allowNull: true },
    approver_comment: { type: DataTypes.TEXT, allowNull: true },
  },
  { sequelize, tableName: 'leave_requests', underscored: true }
);

export class Holiday extends Model {}
Holiday.init(
  {
    id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
    name: { type: DataTypes.STRING, allowNull: false },
    date: { type: DataTypes.DATEONLY, unique: true, allowNull: false },
    region: { type: DataTypes.STRING, defaultValue: 'India' },
  },
  { sequelize, tableName: 'holidays', underscored: true, timestamps: false }
);
export class CompOffRequest extends Model {}

CompOffRequest.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: { model: 'users', key: 'id' },
    },
    work_date: {
      type: DataTypes.DATEONLY,
      allowNull: false,
    },
    days: {
      type: DataTypes.DECIMAL(3, 1),
      allowNull: false,
      defaultValue: 1.0,
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      allowNull: false,
      defaultValue: 'pending',
    },
    approver_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: { model: 'users', key: 'id' },
    },
    approver_comment: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: 'comp_off_requests',
    timestamps: true,
  }
);

User.hasMany(CompOffRequest, { foreignKey: 'user_id', as: 'compOffRequests' });
CompOffRequest.belongsTo(User, { foreignKey: 'user_id', as: 'employee' });
CompOffRequest.belongsTo(User, { foreignKey: 'approver_id', as: 'approver' });

// Associations
User.hasMany(User, { as: 'directReports', foreignKey: 'manager_id' });
User.belongsTo(User, { as: 'manager', foreignKey: 'manager_id' });

User.hasMany(LeaveBalance, { foreignKey: 'user_id' });
LeaveBalance.belongsTo(User, { foreignKey: 'user_id' });
LeaveType.hasMany(LeaveBalance, { foreignKey: 'leave_type_id' });
LeaveBalance.belongsTo(LeaveType, { foreignKey: 'leave_type_id' });

User.hasMany(LeaveRequest, { as: 'requests', foreignKey: 'user_id' });
LeaveRequest.belongsTo(User, { as: 'employee', foreignKey: 'user_id' });
LeaveRequest.belongsTo(User, { as: 'approver', foreignKey: 'approver_id' });
LeaveRequest.belongsTo(LeaveType, { foreignKey: 'leave_type_id' });
