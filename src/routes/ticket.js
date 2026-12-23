const express = require("express");
const router = express.Router();

const authMiddleware = require("../middlewares/auth");
const adminMiddleware = require("../middlewares/checkRole");

const {
  createTicket,
  getTicketById,
  getMyTickets,
  getAllTickets,
  addTicketComment,
  updateTicketStatus,
  delegateTicket,
  exportTicketsCSV,
  getAttachment,
} = require("../controllers/ticket");

const {
  createApprovalRequestService,
  getTicketApprovalsService,
} = require("../services/approval");
const { successResponse, errorResponse } = require("../middlewares/responseHandler");

const multer = require("multer");
const upload = multer({ storage: multer.memoryStorage() });

router.post("/", authMiddleware, upload.array("attachments", 5), createTicket);
router.get("/attachment/:driveItemId", authMiddleware, getAttachment);

router.get("/my", authMiddleware, getMyTickets);

router.get("/admin/export", authMiddleware, adminMiddleware(), exportTicketsCSV);
router.get("/admin", authMiddleware, adminMiddleware(), getAllTickets);
router.post("/admin/:id/comments", authMiddleware, adminMiddleware(), addTicketComment);

router.patch(
  "/admin/:id/status",
  authMiddleware,
  adminMiddleware(),
  updateTicketStatus,
);

router.patch(
  "/admin/:id/delegate",
  authMiddleware,
  adminMiddleware(),
  delegateTicket,
);

router.post("/:id/approvals", authMiddleware, adminMiddleware(), async (req, res) => {
  try {
    const result = await createApprovalRequestService({
      ticketId: req.params.id,
      organizationId: req.user.organizationId,
      requesterId: req.user.id,
      approverId: req.body?.approverId,
      message: req.body?.message,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result, "Approval request sent.");
  } catch (error) {
    console.error("[Ticket Approval] Create failed:", error.message);
    return errorResponse(res, "Could not send approval request.");
  }
});

router.get("/:id/approvals", authMiddleware, async (req, res) => {
  try {
    const result = await getTicketApprovalsService({
      ticketId: req.params.id,
      organizationId: req.user.organizationId,
      user: req.user,
    });
    if (result.status) return errorResponse(res, result.message, result.status);
    return successResponse(res, result);
  } catch (error) {
    console.error("[Ticket Approval] List failed:", error.message);
    return errorResponse(res, "Could not load ticket approvals.");
  }
});

router.get("/:id", authMiddleware, getTicketById);

module.exports = router;
