import { Router } from 'express';
import {
    getCompOffRequests,
    createCompOffRequest,
    approveCompOffRequest,
    rejectCompOffRequest,
} from '../controllers/compOff.controller';

const router = Router();

router.get('/', getCompOffRequests);
router.post('/', createCompOffRequest);
router.patch('/:id/approve', approveCompOffRequest);
router.patch('/:id/reject', rejectCompOffRequest);

export default router;
