"use client";

import { useEffect } from "react";

/**
 * Root error boundary: catches failures in the root layout itself, so it must
 * render its own <html>/<body> and cannot rely on Providers or app CSS.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("HOSTELOS root error:", error);
  }, [error]);

  const details = [error.digest ? `digest=${error.digest}` : null, error.message ? `message=${error.message}` : null]
    .filter(Boolean)
    .join(" | ")
    .slice(0, 600);
  const reportHref = `/report?category=error&source=global-error&page=%2F${details ? `&details=${encodeURIComponent(details)}` : ""}`;

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f8fafc",
          color: "#0f172a",
          fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif",
          padding: "24px",
        }}
      >
        <main data-testid="global-error" style={{ maxWidth: "32rem" }}>
          <p style={{ fontWeight: 800, letterSpacing: "-0.02em", margin: 0 }}>
            HOSTEL<span style={{ color: "#2563eb" }}>OS</span>
          </p>
          <h1 style={{ marginTop: "1rem", fontSize: "1.5rem" }}>Something went wrong on this page</h1>
          <p style={{ lineHeight: 1.6, color: "#475569" }}>
            The app hit an unexpected error. You can try again, or send a report with the error details so the owner
            can fix it.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginTop: "1.5rem" }}>
            <button
              type="button"
              onClick={reset}
              data-testid="error-retry"
              style={{
                minHeight: "44px",
                padding: "0 16px",
                borderRadius: "12px",
                border: "none",
                background: "#2563eb",
                color: "#fff",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Try again
            </button>
            <a
              href={reportHref}
              data-testid="error-report-link"
              style={{
                minHeight: "44px",
                display: "inline-flex",
                alignItems: "center",
                padding: "0 16px",
                borderRadius: "12px",
                border: "1px solid #cbd5e1",
                color: "#0f172a",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              Report this error
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
