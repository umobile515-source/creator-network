import Link from "next/link";
export default function NotFound() {
  return (
    <div className="center">
      <h1>Page not found</h1>
      <p>This page does not exist or was moved.</p>
      <Link className="btn" href="/dashboard">Go to my dashboard</Link>
    </div>
  );
}
