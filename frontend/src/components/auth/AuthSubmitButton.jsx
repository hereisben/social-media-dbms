import Icon from "../ui/Icon.jsx";

export default function AuthSubmitButton({
  submitting = false,
  label,
  loadingLabel = "Please wait...",
}) {
  return (
    <button
      type="submit"
      className="auth-submit"
      disabled={submitting}
      aria-busy={submitting}
    >
      {submitting && (
        <Icon
          name="loader"
          size={18}
          className="auth-spinner"
        />
      )}

      {submitting ? loadingLabel : label}
    </button>
  );
}
