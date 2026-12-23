// Initial recipients for categories that do not have a saved routing rule yet.
const DEFAULT_RECIPIENTS = {
  "Hardware Issue": {
    high: "satish.malusare@cleantechsolar.com",
    medium: "niraj.raut@cleantechsolar.com",
    low: "niraj.raut@cleantechsolar.com",
  },
  Salesforce: {
    high: "sameer.mishra@cleantechsolar.com",
    medium: "nutchaphon.p@cleantechsolar.com",
    low: "nutchaphon.p@cleantechsolar.com",
  },
  SharePoint: {
    high: "satish.malusare@cleantechsolar.com",
    medium: "niraj.raut@cleantechsolar.com",
    low: "niraj.raut@cleantechsolar.com",
  },
  "Business Central - ERP": {
    high: "sameer.mishra@cleantechsolar.com",
    medium: "rajmani.thakur@cleantechsolar.com",
    low: "nutchaphon.p@cleantechsolar.com",
  },
  Application: {
    high: "satish.malusare@cleantechsolar.com",
    medium: "niraj.raut@cleantechsolar.com",
    low: "niraj.raut@cleantechsolar.com",
  },
  VPN: {
    high: "satish.malusare@cleantechsolar.com",
    medium: "niraj.raut@cleantechsolar.com",
    low: "niraj.raut@cleantechsolar.com",
  },
  "System Issue": {
    high: "satish.malusare@cleantechsolar.com",
    medium: "niraj.raut@cleantechsolar.com",
    low: "niraj.raut@cleantechsolar.com",
  },
  "Sim Card": {
    high: "satish.malusare@cleantechsolar.com",
    medium: "satish.malusare@cleantechsolar.com",
    low: "satish.malusare@cleantechsolar.com",
  },
  "Power BI": {
    high: "sameer.mishra@cleantechsolar.com",
    medium: "nutchaphon.p@cleantechsolar.com",
    low: "nutchaphon.p@cleantechsolar.com",
  },
};

const DEPARTMENTS = [
  "IT",
  "FINANCE",
  "PROCUREMENT",
  "PROJECT MANAGEMENT",
  "INFRASTRUCTURE AND DEVELOPMENT",
  "OPERATIONS AND MAINTENANCE",
  "LEGAL",
  "CORPORATE",
  "RISK MANAGEMENT",
  "HR and Administration",
  "Wind",
  "Business Development",
];

module.exports = { DEFAULT_RECIPIENTS, DEPARTMENTS };
