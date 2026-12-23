import * as service from "../services/incident.service.js";

// Express 5 forwards rejected promises to the error handler.
const ok = (res, data, status = 200) => res.status(status).json({ success: true, data });

export const list = async (req, res) =>
  ok(res, await service.listIncidents(req.user.id, req.validatedQuery));

export const show = async (req, res) =>
  ok(res, { incident: await service.getIncident(req.user, req.params.id) });

export const create = async (req, res) =>
  ok(res, { incident: await service.createIncident(req.user.id, req.body) }, 201);

export const update = async (req, res) =>
  ok(res, { incident: await service.updateIncident(req.user.id, req.params.id, req.body) });

export const remove = async (req, res) => {
  await service.deleteIncident(req.user.id, req.params.id);
  ok(res, {});
};

export const comment = async (req, res) =>
  ok(res, { comment: await service.addComment(req.user.id, req.params.id, req.body) }, 201);

export const bookmark = (value) => async (req, res) => {
  await service.setBookmark(req.user.id, req.params.id, value);
  ok(res, {});
};

export const link = async (req, res) => {
  await service.linkTechnique(req.user.id, req.params.id, req.body.techniqueId);
  ok(res, {}, 201);
};

export const unlink = async (req, res) => {
  await service.unlinkTechnique(req.user.id, req.params.id, req.params.techniqueId);
  ok(res, {});
};

export const techniques = async (req, res) =>
  ok(res, { techniques: await service.searchTechniques(req.validatedQuery) });

export const assignees = async (req, res) =>
  ok(res, { users: await service.listAssignees() });

export const stats = async (req, res) => ok(res, await service.getStats(req.user.id));

export const activity = async (req, res) =>
  ok(res, await service.listActivity(req.validatedQuery));
