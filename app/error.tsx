"use client";
import Link from "next/link";

export default function Error({ error }: { error: Error & { digest?: string } }) {
  // A page opened before a new version went live cannot send its forms to the new version.
  // A full reload loads the new version, which fixes that case.
  const stale = /Server Action|older or newer deployment/i.test(error.message || "");
  return (
    <div className="center">
      <h1>Something went wrong</h1>
      <p>
        {stale
          ? "The website was updated while this page was open. Press “Reload page”, then fill in the form again."
          : "Press “Reload page” to try again. If it keeps happening, send the admin the error code below."}
      </p>
      {error.digest && <p className="small muted">Error code: <code>{error.digest}</code></p>}
      <div className="acts">
        <button onClick={() => window.location.reload()}>Reload page</button>
        <Link className="btn ghost" href="/login">Go to log in</Link>
      </div>
    </div>
  );
}
