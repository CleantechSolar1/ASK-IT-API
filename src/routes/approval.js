const express = require("express");
const authMiddleware = require("../middlewares/auth");
const { successResponse, errorResponse } = require("../middlewares/responseHandler");
const {
  getPendingApprovalsForUserService,
  listApprovalsService,
  getApprovalDetailService,
  decideApprovalService,
} = require("../services/approval");

const router = express.Router();

router.use(authMiddleware);

router.get("/pending", async (req, res) => {
  try {
    const approvals = await getPendingApprovalsForUserService({
      userId: req.user.id,
      organizationId: req.user.organizationId,
    });
    return successResponse(res, approvals);
  } catch (error) {
    console.error("[Approval] Pending list failed:", error.message);
    return errorResponse(res, "Could not load pending approvals.");
  }
});

router.get("/", async (req, res) => {
  try {
    const approvals = await listApprovalsService({
      user: req.user,
      organizationId: req.user.organizationId,
      statusFilter: req.query.status,
      scope: req.query.scope,
    });
    return successResponse(res, approvals);
  } catch (error) {
    console.error("[Approval] List failed:", error.message);
    return errorResponse(res, "Could not load approvals.");
  }
});

router.get("/token/:token", async (req, res) => {
  try {
    const result = await getApprovalDetailService({
      token: req.params.token,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
        data: result.data || null,
      });
    }
    return successResponse(res, result.data);
  } catch (error) {
    console.error("[Approval] Get by token failed:", error.message);
    return errorResponse(res, "Could not load approval request.");
  }
});

router.post("/token/:token/approve", async (req, res) => {
  try {
    const result = await decideApprovalService({
      token: req.params.token,
      decision: "Approved",
      comment: req.body?.comment,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result.data, "Approval request approved.");
  } catch (error) {
    console.error("[Approval] Approve by token failed:", error.message);
    return errorResponse(res, "Could not approve request.");
  }
});

router.post("/token/:token/reject", async (req, res) => {
  try {
    const result = await decideApprovalService({
      token: req.params.token,
      decision: "Rejected",
      comment: req.body?.comment,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result.data, "Approval request rejected.");
  } catch (error) {
    console.error("[Approval] Reject by token failed:", error.message);
    return errorResponse(res, "Could not reject request.");
  }
});

router.get("/:id", async (req, res) => {
  try {
    const result = await getApprovalDetailService({
      id: req.params.id,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) {
      return res.status(result.status).json({
        success: false,
        message: result.message,
        data: result.data || null,
      });
    }
    return successResponse(res, result.data);
  } catch (error) {
    console.error("[Approval] Get by id failed:", error.message);
    return errorResponse(res, "Could not load approval request.");
  }
});

router.post("/:id/approve", async (req, res) => {
  try {
    const result = await decideApprovalService({
      id: req.params.id,
      decision: "Approved",
      comment: req.body?.comment,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result.data, "Approval request approved.");
  } catch (error) {
    console.error("[Approval] Approve by id failed:", error.message);
    return errorResponse(res, "Could not approve request.");
  }
});

router.post("/:id/reject", async (req, res) => {
  try {
    const result = await decideApprovalService({
      id: req.params.id,
      decision: "Rejected",
      comment: req.body?.comment,
      user: req.user,
      organizationId: req.user.organizationId,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result.data, "Approval request rejected.");
  } catch (error) {
    console.error("[Approval] Reject by id failed:", error.message);
    return errorResponse(res, "Could not reject request.");
  }
});

module.exports = router;
