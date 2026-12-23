const mongoose = require("mongoose");

const approvalActorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
  },
  { _id: false },
);

const approvalSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Ticket",
      required: true,
      index: true,
    },
    ticketCode: {
      type: String,
      required: true,
      trim: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: true,
      index: true,
    },
    requestedBy: {
      type: approvalActorSchema,
      required: true,
    },
    approver: {
      type: approvalActorSchema,
      required: true,
    },
    status: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
      index: true,
    },
    message: {
      type: String,
      default: "",
      trim: true,
    },
    responseComment: {
      type: String,
      default: "",
      trim: true,
    },
    tokenHash: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    respondedAt: {
      type: Date,
      default: null,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    approvedBy: {
      type: approvalActorSchema,
      default: null,
    },
    rejectedBy: {
      type: approvalActorSchema,
      default: null,
    },
  },
  { timestamps: true },
);

approvalSchema.index({ organizationId: 1, "approver.userId": 1, status: 1 });

module.exports = mongoose.model("Approval", approvalSchema);
