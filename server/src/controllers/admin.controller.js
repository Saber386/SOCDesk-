import {
  listUsers,
  updateUserRole,
  updateUserStatus,
} from "../services/admin.service.js";

export async function getUsers(req, res, next) {
  try {
    const result = await listUsers(req.validatedQuery);

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function changeUserRole(req, res, next) {
  try {
    const user = await updateUserRole(
      req.user.id,
      req.params.id,
      req.body.role
    );

    return res.status(200).json({
      success: true,
      message: "User role updated successfully.",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}

export async function changeUserStatus(req, res, next) {
  try {
    const user = await updateUserStatus(
      req.user.id,
      req.params.id,
      req.body.isActive
    );

    return res.status(200).json({
      success: true,
      message: "User account status updated successfully.",
      data: { user },
    });
  } catch (error) {
    next(error);
  }
}
