const EmailRouting = require("../models/emailRouting");
const { DEFAULT_RECIPIENTS, DEPARTMENTS } = require("../utils/emailRouting");
const { getCategoriesService, normalizeCategoryName } = require("./issueCategory");

const PRIORITIES = ["low", "medium", "high"];
const DEFAULT_ROUTES = new Map(
  Object.entries(DEFAULT_RECIPIENTS).map(([category, recipients]) => [
    category.toLowerCase(),
    { category, recipients },
  ]),
);
const EMAIL_PATTERN = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

const getCategoryKey = (category) =>
  typeof category === "string"
    ? normalizeCategoryName(category).trim().toLowerCase()
    : "";

const getRoutingCategories = async () => {
  const categories = new Map(
    [...DEFAULT_ROUTES].map(([key, route]) => [key, route.category]),
  );
  for (const { name } of await getCategoriesService()) {
    const key = getCategoryKey(name);
    if (key && !categories.has(key)) categories.set(key, name.trim());
  }
  return categories;
};

const getRecipient = (key, priority, savedRecipients) => {
  if (Object.hasOwn(savedRecipients ?? {}, priority)) return savedRecipients[priority];
  return DEFAULT_ROUTES.get(key)?.recipients[priority] ?? null;
};

const toPlainObject = (value) => {
  if (!value) return {};
  if (value instanceof Map) return Object.fromEntries(value);
  return typeof value === "object" ? value : {};
};

const findDepartmentEntry = (savedDepartmentRecipients, department) => {
  if (typeof department !== "string" || !department.trim()) return null;
  const plain = toPlainObject(savedDepartmentRecipients);
  if (Object.hasOwn(plain, department)) return plain[department];

  const target = department.trim().toLowerCase();
  const matchedKey = Object.keys(plain).find(
    (key) => key.trim().toLowerCase() === target,
  );
  return matchedKey ? plain[matchedKey] : null;
};

const normalizeDepartmentRecipients = (savedDepartmentRecipients) => {
  const plain = toPlainObject(savedDepartmentRecipients);
  const result = {};

  const allDepartments = [...DEPARTMENTS];
  for (const key of Object.keys(plain)) {
    if (!allDepartments.some((dept) => dept.toLowerCase() === key.trim().toLowerCase())) {
      allDepartments.push(key);
    }
  }

  for (const department of allDepartments) {
    const entry = findDepartmentEntry(plain, department);
    result[department] = Object.fromEntries(
      PRIORITIES.map((priority) => [priority, entry?.[priority] ?? null]),
    );
  }

  return result;
};

const toRoutingRule = (key, category, savedRule) => ({
  key,
  category,
  departmentWiseAssignment: savedRule?.departmentWiseAssignment ?? false,
  recipients: Object.fromEntries(
    PRIORITIES.map((priority) => [priority, getRecipient(key, priority, savedRule?.recipients)]),
  ),
  departmentRecipients: normalizeDepartmentRecipients(savedRule?.departmentRecipients),
});

const validateEmailValue = (value, label) => {
  const email = typeof value === "string" ? value.trim() : value;
  if (
    email !== null &&
    email !== "" &&
    (typeof email !== "string" ||
      email.length > 254 ||
      email.indexOf("@") > 64 ||
      !EMAIL_PATTERN.test(email))
  ) {
    return { error: `Enter one valid email address for ${label}.` };
  }
  return { email: email || null };
};

const listEmailRouting = async () => {
  const categories = await getRoutingCategories();
  const rules = await EmailRouting.find({ _id: { $in: [...categories.keys()] } }).lean();
  const savedByKey = new Map(rules.map((rule) => [rule._id, rule]));
  return [...categories]
    .map(([key, category]) => toRoutingRule(key, category, savedByKey.get(key)))
    .sort((first, second) => first.category.localeCompare(second.category));
};

const updateEmailRouting = async (
  category,
  { recipients, departmentWiseAssignment, departmentRecipients } = {},
) => {
  const changes = {};

  if (departmentWiseAssignment !== undefined) {
    if (typeof departmentWiseAssignment !== "boolean") {
      return { status: 400, message: "departmentWiseAssignment must be a boolean." };
    }
    changes.departmentWiseAssignment = departmentWiseAssignment;
  }

  if (recipients !== undefined) {
    const entries =
      recipients && typeof recipients === "object" && !Array.isArray(recipients)
        ? Object.entries(recipients)
        : [];
    if (!entries.length || entries.some(([priority]) => !PRIORITIES.includes(priority))) {
      return { status: 400, message: "Provide a recipient for Low, Medium, or High priority." };
    }

    for (const [priority, value] of entries) {
      const { email, error } = validateEmailValue(value, `${priority} priority`);
      if (error) return { status: 400, message: error };
      // A saved null means IT Support only. An absent priority uses its initial recipient.
      changes[`recipients.${priority}`] = email;
    }
  }

  if (departmentRecipients !== undefined) {
    if (
      !departmentRecipients ||
      typeof departmentRecipients !== "object" ||
      Array.isArray(departmentRecipients)
    ) {
      return { status: 400, message: "departmentRecipients must be an object." };
    }

    for (const [department, priorityMap] of Object.entries(departmentRecipients)) {
      const deptName = typeof department === "string" ? department.trim() : "";
      if (!deptName || deptName.includes(".") || deptName.includes("$")) {
        return { status: 400, message: `Invalid department name: ${department}` };
      }

      const entries =
        priorityMap && typeof priorityMap === "object" && !Array.isArray(priorityMap)
          ? Object.entries(priorityMap)
          : null;
      if (!entries || entries.some(([priority]) => !PRIORITIES.includes(priority))) {
        return {
          status: 400,
          message: `Provide valid priorities (low, medium, high) for ${deptName}.`,
        };
      }

      for (const [priority, value] of entries) {
        const { email, error } = validateEmailValue(value, `${deptName} (${priority})`);
        if (error) return { status: 400, message: error };
        changes[`departmentRecipients.${deptName}.${priority}`] = email;
      }
    }
  }

  if (!Object.keys(changes).length) {
    return { status: 400, message: "Provide routing changes to save." };
  }

  const key = getCategoryKey(category);
  const categories = await getRoutingCategories();
  if (!categories.has(key)) {
    return { status: 404, message: "Ticket category not found." };
  }

  const rule = await EmailRouting.findOneAndUpdate(
    { _id: key },
    { $set: changes },
    { upsert: true, returnDocument: "after", runValidators: true },
  ).lean();
  return { rule: toRoutingRule(key, categories.get(key), rule) };
};

const getRoutingEmail = async (category, priority, department) => {
  const key = getCategoryKey(category);
  const normalized = typeof priority === "string" ? priority.trim().toLowerCase() : "";
  const routingPriority = normalized === "critical" ? "high" : normalized;
  if (!key || !PRIORITIES.includes(routingPriority)) return null;

  const rule = await EmailRouting.findById(key).lean();
  const departmentWiseAssignment = rule?.departmentWiseAssignment ?? false;

  if (!departmentWiseAssignment) {
    return getRecipient(key, routingPriority, rule?.recipients);
  }

  const deptEntry = findDepartmentEntry(rule?.departmentRecipients, department);
  const assignedEmail = deptEntry?.[routingPriority] || null;

  if (!assignedEmail) {
    console.warn(
      `[Email routing] No assignment configured for: Category: ${category}, Department: ${department || "N/A"}, Priority: ${priority}`,
    );
    return null;
  }

  return assignedEmail;
};

module.exports = { listEmailRouting, updateEmailRouting, getRoutingEmail };
