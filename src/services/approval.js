const crypto = require("crypto");
const mongoose = require("mongoose");
const Approval = require("../models/approval");
const Ticket = require("../models/ticket");
const User = require("../models/user");
const { sendEmail } = require("./email");
const {
  approvalRequestTemplate,
  approvalDecisionTemplate,
} = require("../utils/emailTemplate");

const FRONTEND_URL = (
  process.env.FRONTEND_URL || "https://askit.cleantechsolar.in"
).replace(/\/+$/, "");

const DEFAULT_EXPIRY_DAYS = 7;

const getExpiryDays = () => {
  const parsed = Number(process.env.APPROVAL_EXPIRY_DAYS);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_EXPIRY_DAYS;
};

const hashToken = (rawToken) =>
  crypto.createHash("sha256").update(String(rawToken)).digest("hex");

const sanitizeApproval = (approvalDoc) => {
  if (!approvalDoc) return null;
  const obj =
    typeof approvalDoc.toObject === "function"
      ? approvalDoc.toObject()
      : { ...approvalDoc };
  delete obj.tokenHash;
  return obj;
};

const recordApprovalAudit = (ticket, actor, action, approval, comment = "") => {
  const actionAt = new Date();
  ticket.lastActionBy = {
    userId: actor.userId,
    name: actor.name,
    email: actor.email,
    action,
    at: actionAt,
  };
  ticket.actionLogs.push({
    action,
    actorId: actor.userId,
    actorName: actor.name,
    actorEmail: actor.email,
    approvalId: approval._id,
    approvalApproverName: approval.approver?.name,
    approvalApproverEmail: approval.approver?.email,
    approvalComment: comment || undefined,
    createdAt: actionAt,
    updatedAt: actionAt,
  });
};

const createApprovalRequestService = async ({
  ticketId,
  organizationId,
  requesterId,
  approverId,
  message = "",
}) => {
  if (!mongoose.isValidObjectId(ticketId)) {
    return { status: 404, message: "Ticket not found." };
  }
  if (!mongoose.isValidObjectId(approverId)) {
    return { status: 400, message: "Please select a valid approver." };
  }

  const ticket = await Ticket.findOne({ _id: ticketId, organizationId }).populate(
    "userId",
    "name email",
  );
  if (!ticket) {
    return { status: 404, message: "Ticket not found." };
  }

  const existingPending = await Approval.findOne({
    ticketId: ticket._id,
    organizationId,
    status: "Pending",
    expiresAt: { $gt: new Date() },
  });
  if (existingPending) {
    return {
      status: 409,
      message: `An approval request is already pending for this ticket (Approver: ${existingPending.approver.name}).`,
    };
  }

  const [requester, approver] = await Promise.all([
    User.findOne({ _id: requesterId, organizationId }).select("name email"),
    User.findOne({
      _id: approverId,
      organizationId,
      isActive: { $ne: false },
    }).select("name email"),
  ]);

  if (!requester) {
    return { status: 404, message: "Requester user not found." };
  }
  if (!approver) {
    return { status: 404, message: "Selected approver not found or inactive." };
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + getExpiryDays() * 24 * 60 * 60 * 1000,
  );
  const trimmedMessage = typeof message === "string" ? message.trim() : "";

  const approval = await Approval.create({
    ticketId: ticket._id,
    ticketCode: ticket.ticketId,
    organizationId,
    requestedBy: {
      userId: requester._id,
      name: requester.name,
      email: requester.email,
    },
    approver: {
      userId: approver._id,
      name: approver.name,
      email: approver.email,
    },
    status: "Pending",
    message: trimmedMessage,
    tokenHash,
    requestedAt: now,
    expiresAt,
  });

  ticket.approvalStatus = "Pending";
  ticket.currentApprovalId = approval._id;
  recordApprovalAudit(
    ticket,
    {
      userId: requester._id,
      name: requester.name,
      email: requester.email,
    },
    "approval_requested",
    approval,
    trimmedMessage,
  );
  await ticket.save();

  const approvalUrl = `${FRONTEND_URL}/approval/${rawToken}`;
  try {
    const html = approvalRequestTemplate({
      ticket,
      approver,
      requestedBy: requester,
      message: trimmedMessage,
      approvalUrl,
      expiresAt,
    });
    await sendEmail(
      approver.email,
      `ASK IT Approval Required – Ticket ${ticket.ticketId}`,
      html,
    );
  } catch (err) {
    console.error("[Approval] Request email failed:", err.message);
  }

  return {
    approval: sanitizeApproval(approval),
    ticket,
  };
};

const getTicketApprovalsService = async ({ ticketId, organizationId, user }) => {
  if (!mongoose.isValidObjectId(ticketId)) {
    return { status: 404, message: "Ticket not found." };
  }

  const query = { _id: ticketId, organizationId };
  if (user.role !== "admin") {
    query.userId = user.id;
  }

  const ticket = await Ticket.findOne(query).select("approvalStatus");
  if (!ticket) {
    return { status: 404, message: "Ticket not found." };
  }

  const approvals = await Approval.find({ ticketId, organizationId })
    .select("-tokenHash")
    .sort({ requestedAt: -1 })
    .lean();

  return {
    approvalStatus: ticket.approvalStatus || "Not Required",
    approvals,
  };
};

const getPendingApprovalsForUserService = async ({ userId, organizationId }) => {
  const approvals = await Approval.find({
    organizationId,
    "approver.userId": userId,
    status: "Pending",
    expiresAt: { $gt: new Date() },
  })
    .select("-tokenHash")
    .populate(
      "ticketId",
      "ticketId category subCategory priority department status description userEmail createdAt",
    )
    .sort({ requestedAt: -1 })
    .lean();

  return approvals;
};

const listApprovalsService = async ({
  user,
  organizationId,
  statusFilter,
  scope,
}) => {
  const query = { organizationId };

  if (!(user.role === "admin" && scope === "all")) {
    query["approver.userId"] = user.id;
  }

  if (statusFilter && ["Pending", "Approved", "Rejected"].includes(statusFilter)) {
    query.status = statusFilter;
  }

  const approvals = await Approval.find(query)
    .select("-tokenHash")
    .populate(
      "ticketId",
      "ticketId category subCategory priority department status description userEmail createdAt",
    )
    .sort({ requestedAt: -1 })
    .lean();

  return approvals;
};

const findApprovalByTokenOrId = async ({ token, id, organizationId }) => {
  const filter = { organizationId };
  if (token) {
    filter.tokenHash = hashToken(token);
  } else if (id && mongoose.isValidObjectId(id)) {
    filter._id = id;
  } else {
    return null;
  }

  return Approval.findOne(filter)
    .populate({
      path: "ticketId",
      select:
        "ticketId category subCategory department priority status description userEmail assignedToEmail assignedToName approvalStatus createdAt userId",
      populate: { path: "userId", select: "name email" },
    });
};

const getApprovalDetailService = async ({ token, id, user, organizationId }) => {
  const approval = await findApprovalByTokenOrId({ token, id, organizationId });
  if (!approval) {
    return { status: 404, message: "Approval request not found." };
  }

  const isIntendedApprover =
    approval.approver?.userId?.toString() === String(user.id);
  const isAdminViewer = Boolean(!token && user.role === "admin");

  if (!isIntendedApprover && !isAdminViewer) {
    return {
      status: 403,
      message: "You are not authorized to approve this request.",
      data: {
        authorized: false,
        approverName: approval.approver?.name || "Assigned Approver",
      },
    };
  }

  const isExpired =
    approval.status === "Pending" &&
    approval.expiresAt &&
    new Date(approval.expiresAt) <= new Date();

  return {
    data: {
      authorized: true,
      canAct: isIntendedApprover && approval.status === "Pending" && !isExpired,
      expired: isExpired,
      approval: sanitizeApproval(approval),
    },
  };
};

const decideApprovalService = async ({
  token,
  id,
  decision,
  comment = "",
  user,
  organizationId,
}) => {
  const trimmedComment = typeof comment === "string" ? comment.trim() : "";
  if (decision === "Rejected" && !trimmedComment) {
    return { status: 400, message: "A rejection reason is required." };
  }

  const approval = await findApprovalByTokenOrId({ token, id, organizationId });
  if (!approval) {
    return { status: 404, message: "Approval request not found." };
  }

  if (approval.approver?.userId?.toString() !== String(user.id)) {
    return {
      status: 403,
      message: `You are not authorized to ${decision === "Approved" ? "approve" : "reject"} this request. Assigned approver: ${approval.approver?.name || "Unknown"}.`,
    };
  }

  if (approval.status !== "Pending") {
    return {
      status: 400,
      message: "This approval request has already been processed.",
    };
  }

  if (approval.expiresAt && new Date(approval.expiresAt) <= new Date()) {
    return {
      status: 400,
      message: "This approval request has expired.",
    };
  }

  const actorUser = await User.findById(user.id).select("name email");
  const actor = {
    userId: actorUser?._id || user.id,
    name: actorUser?.name || user.name || approval.approver.name,
    email: actorUser?.email || user.email || approval.approver.email,
  };

  const now = new Date();
  approval.status = decision;
  approval.respondedAt = now;
  approval.responseComment = trimmedComment;
  if (decision === "Approved") {
    approval.approvedBy = actor;
  } else {
    approval.rejectedBy = actor;
  }
  await approval.save();

  const ticket = await Ticket.findOne({
    _id: approval.ticketId?._id || approval.ticketId,
    organizationId,
  });

  if (ticket) {
    ticket.approvalStatus = decision;
    recordApprovalAudit(
      ticket,
      actor,
      decision === "Approved" ? "approval_approved" : "approval_rejected",
      approval,
      trimmedComment,
    );
    await ticket.save();

    const recipients = new Set();
    if (ticket.userEmail) recipients.add(ticket.userEmail.trim().toLowerCase());
    if (ticket.assignedToEmail) {
      recipients.add(ticket.assignedToEmail.trim().toLowerCase());
    }

    if (recipients.size > 0) {
      const ticketUrl = `${FRONTEND_URL}/my-tickets`;
      try {
        const html = approvalDecisionTemplate({
          ticket,
          approval,
          decision,
          actor,
          ticketUrl,
        });
        await sendEmail(
          [...recipients],
          `ASK IT Approval ${decision} – ${ticket.ticketId}`,
          html,
        );
      } catch (err) {
        console.error("[Approval] Decision notification email failed:", err.message);
      }
    }
  }

  return {
    data: {
      approval: sanitizeApproval(approval),
      ticket,
    },
  };
};

module.exports = {
  createApprovalRequestService,
  getTicketApprovalsService,
  getPendingApprovalsForUserService,
  listApprovalsService,
  getApprovalDetailService,
  decideApprovalService,
};
