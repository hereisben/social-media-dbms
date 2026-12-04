export default function PlaceholderPage({
  title,
  description = "This page is under development.",
}) {
  return (
    <section className="placeholder-page">
      <h1>{title}</h1>
      <p>{description}</p>
    </section>
  );
}
