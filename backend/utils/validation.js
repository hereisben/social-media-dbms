const MAX_INT = 2147483647;

// Validate a positive PostgreSQL INTEGER.
function parseId(value) {
  if (typeof value === "string") {
    if (!/^\d+$/.test(value)) {
      return null;
    }

    value = Number(value);
  }

  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value <= 0 ||
    value > MAX_INT
  ) {
    return null;
  }

  return value;
}

// Validate a pagination limit.
function parseLimit(value, defaultValue = 20, maxValue = 100) {
  if (value === undefined) {
    return defaultValue;
  }

  const limit = parseId(value);

  if (limit === null || limit > maxValue) {
    return null;
  }

  return limit;
}

// Validate a pagination offset.
function parseOffset(value) {
  if (value === undefined) {
    return 0;
  }

  if (typeof value === "string") {
    if (!/^\d+$/.test(value)) {
      return null;
    }

    value = Number(value);
  }

  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_INT
  ) {
    return null;
  }

  return value;
}

// Validate and normalize text input.
function parseText(value, maxLength, allowEmpty = false) {
  if (typeof value !== "string") {
    return null;
  }

  const text = value.trim();

  if ((!allowEmpty && text.length === 0) || text.length > maxLength) {
    return null;
  }

  return text;
}

module.exports = {
  parseId,
  parseLimit,
  parseOffset,
  parseText,
};
