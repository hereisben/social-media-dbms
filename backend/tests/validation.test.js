"use strict";

const assert = require("node:assert/strict");

const {
  parseId,
  parseLimit,
  parseOffset,
  parseText,
} = require("../utils/validation");

let passed = 0;

function check(name, actual, expected) {
  assert.equal(actual, expected);
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

console.log("\n=== VALIDATION UNIT TESTS ===");

// 1. ID validation
console.log("\n--- ID Validation ---");

check("Valid string ID", parseId("5"), 5);
check("Valid numeric ID", parseId(10), 10);
check("Invalid alphanumeric ID", parseId("5abc"), null);
check("Fractional ID", parseId("1.5"), null);
check("Negative ID", parseId("-1"), null);
check("Zero ID", parseId("0"), null);
check("PostgreSQL INTEGER overflow", parseId("2147483648"), null);

// 2. Limit validation
console.log("\n--- Limit Validation ---");

check("Default limit", parseLimit(undefined), 20);
check("Valid limit", parseLimit("50"), 50);
check("Limit exceeds maximum", parseLimit("101"), null);
check("Zero limit", parseLimit("0"), null);

// 3. Offset validation
console.log("\n--- Offset Validation ---");

check("Default offset", parseOffset(undefined), 0);
check("Zero offset", parseOffset("0"), 0);
check("Valid offset", parseOffset("40"), 40);
check("Negative offset", parseOffset("-1"), null);

// 4. Text validation
console.log("\n--- Text Validation ---");

check("Trim whitespace", parseText(" Hello ", 2000), "Hello");
check("Reject whitespace-only text", parseText("   ", 2000), null);
check("Allow empty bio", parseText("", 300, true), "");
check("Reject non-string input", parseText(123, 300), null);
check("Reject oversized text", parseText("abcd", 3), null);

console.log("\n========== TEST SUMMARY ==========");
console.log(`Passed: ${passed}`);
console.log("Failed: 0");
console.log("==================================");
console.log("\nALL VALIDATION TESTS PASSED");
