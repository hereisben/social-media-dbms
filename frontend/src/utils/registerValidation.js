export function validateRegistration({
  username = "",
  email = "",
  password = "",
  confirmPassword = "",
  bio = "",
} = {}) {
  const normalizedUsername = username.trim();
  const normalizedEmail = email.trim();
  const normalizedBio = bio.trim();

  if (!normalizedUsername) {
    return "Please enter a username.";
  }

  if (
    normalizedUsername.length < 3 ||
    normalizedUsername.length > 30
  ) {
    return "Username must be between 3 and 30 characters.";
  }

  if (!/^[a-zA-Z0-9_]+$/.test(normalizedUsername)) {
    return "Username may only contain letters, numbers, and underscores.";
  }

  if (!normalizedEmail) {
    return "Please enter your email.";
  }

  if (
    normalizedEmail.length > 255 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return "Please enter a valid email address.";
  }

  if (!password) {
    return "Please enter a password.";
  }

  if (password.length < 8) {
    return "Password must contain at least 8 characters.";
  }

  const passwordBytes = new TextEncoder()
    .encode(password).length;

  if (passwordBytes > 72) {
    return "Password must not exceed 72 UTF-8 bytes.";
  }

  if (!confirmPassword) {
    return "Please confirm your password.";
  }

  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }

  if (normalizedBio.length > 300) {
    return "Bio must not exceed 300 characters.";
  }

  return null;
}

export function getRegistrationPayload({
  username,
  email,
  password,
  bio = "",
}) {
  return {
    username: username.trim(),
    email: email.trim(),
    password,
    bio: bio.trim(),
  };
}
