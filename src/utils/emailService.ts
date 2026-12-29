import nodemailer from 'nodemailer';
import { User } from '../models';

interface LeaveEmailPayload {
  event: 'applied' | 'approved' | 'rejected';
  employeeId: string;
  leaveTypeName: string;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  approverComment?: string;
}

const isSmtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);

const transporter = isSmtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    })
  : null;

export async function sendLeaveNotification(payload: LeaveEmailPayload): Promise<void> {
  try {
    // 1. Fetch employee + their reporting manager
    const employee = await User.findByPk(payload.employeeId, {
      include: [{ model: User, as: 'manager', attributes: ['id', 'name', 'email'] }],
    });

    if (!employee) return;

    // 2. Fetch all HR / Admin users
    const hrAdmins = await User.findAll({
      where: { role: 'admin' },
      attributes: ['email'],
    });

    const recipients = new Set<string>();

    // Add HR emails
    for (const admin of hrAdmins) {
      const email = admin.getDataValue('email');
      if (email) recipients.add(email);
    }

    // Add reporting manager email
    const manager = (employee as any).manager;
    if (manager?.email) {
      recipients.add(manager.email);
    }

    // Notify the employee when their leave is approved or rejected
    if (payload.event === 'approved' || payload.event === 'rejected') {
      const empEmail = employee.getDataValue('email');
      if (empEmail) recipients.add(empEmail);
    }

    const to = Array.from(recipients);
    if (to.length === 0) return;

    const employeeName = employee.getDataValue('name');
    const subjectMap = {
      applied: `[Alliaro Leave] New Request: ${employeeName} (${payload.totalDays} day(s))`,
      approved: `[Alliaro Leave] Approved: ${employeeName} (${payload.startDate} to ${payload.endDate})`,
      rejected: `[Alliaro Leave] Rejected: ${employeeName} (${payload.startDate} to ${payload.endDate})`,
    };

    const html = `
      <div style="font-family: Arial, sans-serif; background:#070a08; color:#e4e4e7; padding:24px; border-radius:8px;">
        <h2 style="color:#34d399; margin-top:0;">Alliaro Leave Portal</h2>
        <p>Leave request status: <strong style="text-transform:uppercase;">${payload.event}</strong></p>
        <table style="width:100%; border-collapse:collapse; margin-top:12px;">
          <tr><td style="padding:6px 0; color:#a1a1aa;">Employee</td><td>${employeeName}</td></tr>
          <tr><td style="padding:6px 0; color:#a1a1aa;">Leave Type</td><td>${payload.leaveTypeName}</td></tr>
          <tr><td style="padding:6px 0; color:#a1a1aa;">Dates</td><td>${payload.startDate} → ${payload.endDate} (${payload.totalDays} day(s))</td></tr>
          <tr><td style="padding:6px 0; color:#a1a1aa;">Reason</td><td>${payload.reason}</td></tr>
          ${
            payload.approverComment
              ? `<tr><td style="padding:6px 0; color:#a1a1aa;">Manager Comment</td><td>${payload.approverComment}</td></tr>`
              : ''
          }
        </table>
      </div>
    `;

    if (!transporter) {
      console.log('📧 [DEV EMAIL - SMTP not configured]', {
        to,
        subject: subjectMap[payload.event],
      });
      return;
    }

    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: to.join(', '),
      subject: subjectMap[payload.event],
      html,
    });
  } catch (err) {
    // Log error without failing the API response (DB transaction already committed)
    console.error('Failed to send leave notification email:', err);
  }
}

interface CompOffEmailPayload {
  event: 'applied' | 'approved' | 'rejected';
  employeeId: string;
  workDate: string;
  days: number;
  reason: string;
  approverComment?: string;
}

export async function sendCompOffNotification(payload: CompOffEmailPayload): Promise<void> {
  try {
    const employee = await User.findByPk(payload.employeeId, {
      include: [{ model: User, as: 'manager', attributes: ['id', 'name', 'email'] }],
    });
    if (!employee) return;

    const hrAdmins = await User.findAll({ where: { role: 'admin' }, attributes: ['email'] });
    const recipients = new Set<string>();

    for (const admin of hrAdmins) {
      const email = admin.getDataValue('email');
      if (email) recipients.add(email);
    }

    const manager = (employee as any).manager;
    if (manager?.email) recipients.add(manager.email);

    if (payload.event === 'approved' || payload.event === 'rejected') {
      const empEmail = employee.getDataValue('email');
      if (empEmail) recipients.add(empEmail);
    }

    const to = Array.from(recipients);
    if (to.length === 0) return;

    const employeeName = employee.getDataValue('name');
    const subjectMap = {
      applied: `[Alliaro Comp Off] New Request: ${employeeName} (${payload.days} day(s))`,
      approved: `[Alliaro Comp Off] Approved & Credited: ${employeeName} (+${payload.days} day(s))`,
      rejected: `[Alliaro Comp Off] Rejected: ${employeeName} (${payload.workDate})`,
    };

    if (!transporter) {
      console.log('📧 [DEV EMAIL - COMP OFF]', {
        to,
        subject: subjectMap[payload.event],
        workDate: payload.workDate,
        days: payload.days,
        approverComment: payload.approverComment,
      });
      return;
    }

    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: to.join(', '),
      subject: subjectMap[payload.event],
      html: `
        <div style="font-family: Arial, sans-serif; background:#070a08; color:#e4e4e7; padding:24px; border-radius:8px;">
          <h2 style="color:#34d399; margin-top:0;">Alliaro Leave Portal — Comp Off</h2>
          <p>Comp Off status: <strong style="text-transform:uppercase;">${payload.event}</strong></p>
          <p><strong>Employee:</strong> ${employeeName}</p>
          <p><strong>Work Date:</strong> ${payload.workDate} (${payload.days} day(s))</p>
          <p><strong>Reason:</strong> ${payload.reason}</p>
          ${payload.approverComment ? `<p><strong>Manager Comment:</strong> ${payload.approverComment}</p>` : ''}
        </div>
      `,
    });
  } catch (err) {
    console.error('Failed to send comp off notification:', err);
  }
}
