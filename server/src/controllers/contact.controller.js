import {
  createContact,
  getContact,
  listContacts,
  removeContact,
  updateContact,
} from '../services/contact.service.js';

export async function getMyContacts(req, res) {
  const result = await listContacts(req.user.id, res.locals.query);

  res.json({ success: true, data: result });
}

export async function addContact(req, res) {
  const contact = await createContact(req.user.id, req.body);

  res.status(201).json({ success: true, message: 'Contact added', data: { contact } });
}

export async function getMyContact(req, res) {
  const contact = await getContact(req.user.id, req.params.id);

  res.json({ success: true, data: { contact } });
}

export async function editContact(req, res) {
  const contact = await updateContact(req.user.id, req.params.id, req.body);

  res.json({ success: true, message: 'Contact saved', data: { contact } });
}

export async function deleteContact(req, res) {
  await removeContact(req.user.id, req.params.id);

  res.json({ success: true, message: 'Contact deleted' });
}