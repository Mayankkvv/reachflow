import { Router } from 'express';
import {
  addContact,
  deleteContact,
  editContact,
  getMyContact,
  getMyContacts,
} from '../controllers/contact.controller.js';
import { importMyContacts } from '../controllers/contactImport.controller.js';
import { importLimiter } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { uploadCsvFile } from '../middleware/upload.js';
import { validate, validateQuery } from '../middleware/validate.js';
import {
  contactQuerySchema,
  contactSchema,
  importQuerySchema,
} from '../validators/contact.validator.js';

const router = Router();

router.use(requireAuth); // every contact route needs a login

router.get('/', validateQuery(contactQuerySchema), getMyContacts);
router.post('/', validate(contactSchema), addContact);
router.post(
  '/import',
  importLimiter,
  validateQuery(importQuerySchema),
  uploadCsvFile,
  importMyContacts
);
router.get('/:id', getMyContact);
router.put('/:id', validate(contactSchema), editContact);
router.delete('/:id', deleteContact);

export default router;