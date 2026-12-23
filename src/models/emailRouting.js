const mongoose = require("mongoose");

const priorityRecipientsSchema = new mongoose.Schema(
  {
    low: String,
    medium: String,
    high: String,
  },
  { _id: false },
);

const emailRoutingSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    departmentWiseAssignment: {
      type: Boolean,
      default: false,
    },
    recipients: {
      low: String,
      medium: String,
      high: String,
    },
    departmentRecipients: {
      type: Map,
      of: priorityRecipientsSchema,
      default: {},
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("EmailRouting", emailRoutingSchema);
