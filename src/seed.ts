import { sequelize } from './config/database';
import { User, LeaveType, LeaveBalance, Holiday } from './models';

async function seed() {
  await sequelize.authenticate();
  await sequelize.sync({ alter: true }); // creates/updates tables in Supabase, including comp_off_requests

  const [admin] = await User.findOrCreate({
    where: { email: 'priya.admin@company.com' },
    defaults: {
      name: 'Priya Nair',
      role: 'admin',
      department: 'HR',
    },
  });

  const [manager] = await User.findOrCreate({
    where: { email: 'rohan.manager@company.com' },
    defaults: {
      name: 'Rohan Mehta',
      role: 'manager',
      manager_id: admin.getDataValue('id'),
      department: 'Engineering',
    },
  });

  const [emp1] = await User.findOrCreate({
    where: { email: 'aarav.dev@company.com' },
    defaults: {
      name: 'Aarav Sharma',
      role: 'employee',
      manager_id: manager.getDataValue('id'),
      department: 'Engineering',
    },
  });

  const [casual] = await LeaveType.findOrCreate({
    where: { name: 'Casual Leave' },
    defaults: { default_annual_quota: 12, carry_forward_limit: 0, requires_attachment: false, is_paid: true },
  });
  const [sick] = await LeaveType.findOrCreate({
    where: { name: 'Sick Leave' },
    defaults: { default_annual_quota: 10, carry_forward_limit: 0, requires_attachment: true, is_paid: true },
  });
  const [earned] = await LeaveType.findOrCreate({
    where: { name: 'Earned Leave' },
    defaults: { default_annual_quota: 15, carry_forward_limit: 15, requires_attachment: false, is_paid: true },
  });
  const [compOff] = await LeaveType.findOrCreate({
    where: { name: 'Comp Off' },
    defaults: { default_annual_quota: 0, carry_forward_limit: 0, requires_attachment: false, is_paid: true },
  });

  const users = [admin, manager, emp1];
  const leaveQuotas = [
    { type: casual, allocated: 12 },
    { type: sick, allocated: 10 },
    { type: earned, allocated: 15 },
    { type: compOff, allocated: 0 },
  ];

  for (const user of users) {
    for (const { type, allocated } of leaveQuotas) {
      await LeaveBalance.findOrCreate({
        where: {
          user_id: user.getDataValue('id'),
          leave_type_id: type.getDataValue('id'),
          year: 2026,
        },
        defaults: {
          allocated_days: allocated,
          used_days: 0,
          pending_days: 0,
        },
      });
    }
  }

  await Holiday.bulkCreate(
    [
      { name: 'Republic Day', date: '2026-01-26', region: 'India' },
      { name: 'Independence Day', date: '2026-08-15', region: 'India' },
      { name: 'Gandhi Jayanti', date: '2026-10-02', region: 'India' },
    ],
    { ignoreDuplicates: true }
  );

  console.log('Seeded Supabase database via Sequelize successfully.');
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
