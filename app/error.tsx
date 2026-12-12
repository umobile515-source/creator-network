"use client";
import Link from "next/link";

export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="center">
      <h1>Something went wrong</h1>
      <p>Please try again. If it keeps happening, send the admin the error code below.</p>
      {error.digest && <p className="small muted">Error code: <code>{error.digest}</code></p>}
      <div className="acts">
        <button onClick={reset}>Try again</button>
        <Link className="btn ghost" href="/login">Go to log in</Link>
      </div>
    </div>
  );
}
