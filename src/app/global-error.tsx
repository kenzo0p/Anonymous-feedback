"use client";

// Catches errors thrown in the root layout itself. It replaces the whole
// document, so it renders its own <html>/<body> with inline styles.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#0A0A0A",
          color: "#fafafa",
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          textAlign: "center",
          padding: "24px",
        }}
      >
        <div>
          <p
            style={{
              fontSize: "12px",
              letterSpacing: "0.18em",
              textTransform: "uppercase",
              color: "#8a8a8a",
              margin: 0,
            }}
          >
            Error
          </p>
          <h1
            style={{
              fontSize: "28px",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              margin: "12px 0 8px",
            }}
          >
            Something went wrong
          </h1>
          <p style={{ color: "#a3a3a3", margin: "0 0 24px", fontSize: "14px" }}>
            Please try again.
          </p>
          <button
            onClick={reset}
            style={{
              background: "#fafafa",
              color: "#0A0A0A",
              border: "none",
              borderRadius: "8px",
              padding: "10px 18px",
              fontSize: "14px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
