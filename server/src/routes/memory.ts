import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth';
import { 
  getMemory, 
  createMemory, 
  deleteMemory, 
  searchSemantic 
} from '../controllers/memoryController';

const router = Router();

// Routes
router.get('/', authMiddleware, getMemory);
router.post('/', authMiddleware, createMemory);
router.delete('/:id', authMiddleware, deleteMemory);
router.get('/search', authMiddleware, searchSemantic);

export default router;
