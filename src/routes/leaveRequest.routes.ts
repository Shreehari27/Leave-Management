import { Router } from 'express';
import {
  getLeaveRequests,
  createLeaveRequest,
  approveLeaveRequest,
  rejectLeaveRequest,
  cancelLeaveRequest,
  getTeamCalendar,
} from '../controllers/leaveRequest.controller';

const router = Router();

router.get('/team-calendar', getTeamCalendar);
router.get('/', getLeaveRequests);
router.post('/', createLeaveRequest);
router.patch('/:id/approve', approveLeaveRequest);
router.patch('/:id/reject', rejectLeaveRequest);
router.patch('/:id/cancel', cancelLeaveRequest);

export default router;
