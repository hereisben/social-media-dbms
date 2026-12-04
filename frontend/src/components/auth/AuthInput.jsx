import { useState } from "react";

import Icon from "../ui/Icon.jsx";

export default function AuthInput({
  id,
  label,
  icon,
  type = "text",
  disabled = false,
  ...inputProps
}) {
  const [showPassword, setShowPassword] = useState(false);

  const isPassword = type === "password";

  const inputType =
    isPassword && showPassword ? "text" : type;

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>

      <div className="auth-input-wrapper">
        {icon && (
          <span className="auth-input-icon">
            <Icon name={icon} size={18} />
          </span>
        )}

        <input
          {...inputProps}
          id={id}
          type={inputType}
          disabled={disabled}
          className={
            isPassword
              ? "auth-input auth-input-password"
              : "auth-input"
          }
        />

        {isPassword && (
          <button
            type="button"
            className="auth-password-toggle"
            aria-label={
              showPassword
                ? "Hide password"
                : "Show password"
            }
            aria-controls={id}
            disabled={disabled}
            onClick={() =>
              setShowPassword(value => !value)
            }
          >
            <Icon
              name={showPassword ? "eye-off" : "eye"}
              size={18}
            />
          </button>
        )}
      </div>
    </div>
  );
}
