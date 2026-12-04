export default function AuthTextarea({
  id,
  label,
  value = "",
  maxLength = 300,
  disabled = false,
  ...textareaProps
}) {
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>

      <textarea
        {...textareaProps}
        id={id}
        className="auth-textarea"
        value={value}
        maxLength={maxLength}
        disabled={disabled}
        aria-describedby={`${id}-counter`}
      />

      <p
        id={`${id}-counter`}
        className="auth-hint auth-character-count"
      >
        {value.length}/{maxLength}
      </p>
    </div>
  );
}
