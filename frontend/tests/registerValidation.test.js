import { describe, expect, it } from "vitest";

import {
  validateRegistration,
  getRegistrationPayload,
} from "../src/utils/registerValidation.js";

const valid = {
  username: "frontend_user",
  email: "frontend@example.com",
  password: "Frontend123!",
  confirmPassword: "Frontend123!",
  bio: "Hello everyone",
};

describe("Registration validation", () => {
  it("accepts valid registration", () => {
    expect(validateRegistration(valid)).toBeNull();
  });

  it("accepts an empty optional bio", () => {
    expect(
      validateRegistration({ ...valid, bio: "" }),
    ).toBeNull();
  });

  it("accepts trimmed username and email", () => {
    expect(
      validateRegistration({
        ...valid,
        username: "  frontend_user  ",
        email: "  frontend@example.com  ",
      }),
    ).toBeNull();
  });

  it.each([
    "",
    "   ",
  ])("rejects empty username %j", username => {
    expect(
      validateRegistration({ ...valid, username }),
    ).toBe("Please enter a username.");
  });

  it.each([
    "ab",
    "a".repeat(31),
  ])("rejects invalid username length %s", username => {
    expect(
      validateRegistration({ ...valid, username }),
    ).toBe(
      "Username must be between 3 and 30 characters.",
    );
  });

  it.each([
    "abc def",
    "user-name",
    "user.name",
    "user@name",
    "user!",
  ])("rejects invalid username format %s", username => {
    expect(
      validateRegistration({ ...valid, username }),
    ).toBe(
      "Username may only contain letters, numbers, and underscores.",
    );
  });

  it.each([
    "abc",
    "a".repeat(30),
    "USER_123",
  ])("accepts valid username %s", username => {
    expect(
      validateRegistration({ ...valid, username }),
    ).toBeNull();
  });

  it("rejects empty email", () => {
    expect(
      validateRegistration({ ...valid, email: " " }),
    ).toBe("Please enter your email.");
  });

  it.each([
    "invalid",
    "user@",
    "@example.com",
    "user@example",
    "user name@example.com",
    "user@@example.com",
    `${"a".repeat(256)}@example.com`,
  ])("rejects invalid email %s", email => {
    expect(
      validateRegistration({ ...valid, email }),
    ).toBe("Please enter a valid email address.");
  });

  it("rejects empty password", () => {
    expect(
      validateRegistration({ ...valid, password: "" }),
    ).toBe("Please enter a password.");
  });

  it("rejects passwords shorter than 8 characters", () => {
    expect(
      validateRegistration({
        ...valid,
        password: "1234567",
        confirmPassword: "1234567",
      }),
    ).toBe(
      "Password must contain at least 8 characters.",
    );
  });

  it.each([
    "a".repeat(8),
    "a".repeat(72),
    "é".repeat(36),
  ])("accepts valid password boundaries %#", password => {
    expect(
      validateRegistration({
        ...valid,
        password,
        confirmPassword: password,
      }),
    ).toBeNull();
  });

  it.each([
    "a".repeat(73),
    "é".repeat(37),
    "🙂".repeat(19),
  ])("rejects passwords exceeding 72 bytes %#", password => {
    expect(
      validateRegistration({
        ...valid,
        password,
        confirmPassword: password,
      }),
    ).toBe(
      "Password must not exceed 72 UTF-8 bytes.",
    );
  });

  it("rejects empty confirmation", () => {
    expect(
      validateRegistration({
        ...valid,
        confirmPassword: "",
      }),
    ).toBe("Please confirm your password.");
  });

  it("rejects mismatched passwords", () => {
    expect(
      validateRegistration({
        ...valid,
        confirmPassword: "Different123!",
      }),
    ).toBe("Passwords do not match.");
  });

  it("accepts bio of exactly 300 characters", () => {
    expect(
      validateRegistration({
        ...valid,
        bio: "a".repeat(300),
      }),
    ).toBeNull();
  });

  it("rejects bio exceeding 300 characters", () => {
    expect(
      validateRegistration({
        ...valid,
        bio: "a".repeat(301),
      }),
    ).toBe("Bio must not exceed 300 characters.");
  });
});

describe("Registration payload", () => {
  it("creates the expected API payload", () => {
    expect(getRegistrationPayload(valid)).toEqual({
      username: valid.username,
      email: valid.email,
      password: valid.password,
      bio: valid.bio,
    });
  });

  it("trims username, email, and bio", () => {
    expect(
      getRegistrationPayload({
        ...valid,
        username: "  frontend_user  ",
        email: "  frontend@example.com  ",
        bio: "  Hello everyone  ",
      }),
    ).toEqual({
      username: "frontend_user",
      email: "frontend@example.com",
      password: valid.password,
      bio: "Hello everyone",
    });
  });

  it("preserves password whitespace", () => {
    const password = "  Password123!  ";

    expect(
      getRegistrationPayload({
        ...valid,
        password,
      }).password,
    ).toBe(password);
  });

  it("excludes confirmPassword", () => {
    expect(
      getRegistrationPayload(valid),
    ).not.toHaveProperty("confirmPassword");
  });

  it("defaults missing bio to an empty string", () => {
    expect(
      getRegistrationPayload({
        username: valid.username,
        email: valid.email,
        password: valid.password,
      }).bio,
    ).toBe("");
  });
});
