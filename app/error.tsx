"use client";
export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="center">
      <h1>Something went wrong</h1>
      <p>Please try again. If it keeps happening, contact the admin.</p>
      <button onClick={reset}>Try again</button>
    </div>
  );
}
