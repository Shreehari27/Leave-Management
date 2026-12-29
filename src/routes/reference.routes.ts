import {
  getUsers,
  getLeaveTypes,
  getHolidays,
  createHoliday,
  updateHoliday,
  deleteHoliday,
  bulkUpsertHolidays,
  getUserBalances,
  getTeamBalances,
} from '../controllers/reference.controller';
import { Router } from 'express';


const router = Router();

router.get('/users', getUsers);
router.get('/leave-types', getLeaveTypes);
router.get('/holidays', getHolidays);
router.post('/holidays/bulk', bulkUpsertHolidays);
router.post('/holidays', createHoliday);
router.put('/holidays/:id', updateHoliday);
router.delete('/holidays/:id', deleteHoliday);
router.get('/balances/:userId', getUserBalances);
router.get('/balances', getTeamBalances);
router.get('/balances/:userId', getUserBalances);

export default router;
