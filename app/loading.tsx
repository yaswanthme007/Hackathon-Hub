export default function Loading() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6" role="status">
      <span className="sr-only">Loading</span>
      <div className="mb-6 h-10 w-72 max-w-full rounded-md bg-line" />
      <div className="h-96 rounded-lg bg-line" />
    </div>
  );
}
