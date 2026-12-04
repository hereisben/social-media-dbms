export default function LoadingScreen({
  message = "Loading...",
}) {
  return (
    <main
      className="loading-screen"
      role="status"
      aria-live="polite"
    >
      <p>{message}</p>
    </main>
  );
}
