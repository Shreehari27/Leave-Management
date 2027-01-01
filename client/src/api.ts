const API_BASE =
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.PROD ? '/api' : 'http://localhost:5432/api');


export interface User {
  id: string;
  name: string;
  email: string;
  role: 'employee' | 'manager' | 'admin';
  department: string;
  manager?: { id: string; name: string; email: string } | null;
}

export interface LeaveType {
  id: string;
  name: string;
  is_paid: boolean;
  requires_attachment: boolean;
}

export interface LeaveBalance {
  id: string;
  leave_type_id: string;
  year: number;
  allocated_days: string;
  used_days: string;
  pending_days: string;
  LeaveType: LeaveType;
}

export interface LeaveRequest {
  id: string;
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  duration_type: 'full_day' | 'first_half' | 'second_half';
  total_days: string;
  reason: string;
  attachment_url: string | null;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled';
  approver_comment: string | null;
  employee?: User;
  LeaveType?: LeaveType;
}

export async function fetchUsers(): Promise<User[]> {
  const res = await fetch(`${API_BASE}/users`);
  return res.json();
}

export async function fetchLeaveTypes(): Promise<LeaveType[]> {
  const res = await fetch(`${API_BASE}/leave-types`);
  return res.json();
}

export async function fetchBalances(userId: string): Promise<LeaveBalance[]> {
  const res = await fetch(`${API_BASE}/balances/${userId}?year=${new Date().getFullYear()}`);
  return res.json();
}

export async function fetchLeaveRequests(userId?: string): Promise<LeaveRequest[]> {
  const url = userId
    ? `${API_BASE}/leave-requests?userId=${userId}`
    : `${API_BASE}/leave-requests`;
  const res = await fetch(url);
  return res.json();
}

export async function submitLeaveRequest(payload: {
  user_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  duration_type: string;
  reason: string;
  attachment_url?: string;
}) {
  const res = await fetch(`${API_BASE}/leave-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to submit request');
  return data;
}

export async function actionLeaveRequest(
  id: string,
  action: 'approve' | 'reject' | 'cancel',
  body?: { approver_id: string; approver_comment: string }
) {
  const res = await fetch(`${API_BASE}/leave-requests/${id}/${action}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Failed to ${action} request`);
  return data;
}

export interface Holiday {
  id: string;
  name: string;
  date: string;
  region?: string;
}

export interface TeamCalendarData {
  month: string;
  daysInMonth: number;
  team: User[];
  leaves: LeaveRequest[];
  holidays: Holiday[];
}

export async function fetchTeamCalendar(
  month: string,
  managerId?: string
): Promise<TeamCalendarData> {
  const params = new URLSearchParams({ month });
  if (managerId) params.set('managerId', managerId);
  const res = await fetch(`${API_BASE}/leave-requests/team-calendar?${params.toString()}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to load team calendar');
  return data;
}

export async function fetchHolidays(): Promise<Holiday[]> {
  const res = await fetch(`${API_BASE}/holidays`);
  return res.json();
}

export async function createHoliday(payload: { name: string; date: string; region?: string }) {
  const res = await fetch(`${API_BASE}/holidays`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to add holiday');
  return data;
}

export async function updateHoliday(
  id: string,
  payload: { name: string; date: string; region?: string }
) {
  const res = await fetch(`${API_BASE}/holidays/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to update holiday');
  return data;
}

export async function deleteHoliday(id: string) {
  const res = await fetch(`${API_BASE}/holidays/${id}`, { method: 'DELETE' });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to delete holiday');
  return data;
}

export async function bulkSaveHolidays(
  holidays: Array<{ name: string; date: string; region?: string }>
) {
  const res = await fetch(`${API_BASE}/holidays/bulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ holidays }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to bulk save holidays');
  return data;
}

export interface CompOffRequest {
  id: string;
  user_id: string;
  work_date: string;
  days: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  approver_comment: string | null;
  employee?: User;
}

export async function fetchCompOffRequests(userId?: string): Promise<CompOffRequest[]> {
  const url = userId ? `${API_BASE}/comp-offs?userId=${userId}` : `${API_BASE}/comp-offs`;
  const res = await fetch(url);
  return res.json();
}

export async function submitCompOff(payload: {
  user_id: string;
  work_date: string;
  days: number;
  reason: string;
}) {
  const res = await fetch(`${API_BASE}/comp-offs`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to submit comp off');
  return data;
}

export async function actionCompOff(
  id: string,
  action: 'approve' | 'reject',
  body: { approver_id: string; approver_comment: string }
) {
  const res = await fetch(`${API_BASE}/comp-offs/${id}/${action}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `Failed to ${action} comp off`);
  return data;
}

export interface TeamMemberBalances extends User {
  LeaveBalances: LeaveBalance[];
}

export async function fetchTeamBalances(
  year = new Date().getFullYear(),
  managerId?: string
): Promise<TeamMemberBalances[]> {
  const params = new URLSearchParams({ year: String(year) });
  if (managerId) params.set('managerId', managerId);
  const res = await fetch(`${API_BASE}/balances?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch team balances');
  return res.json();
}
