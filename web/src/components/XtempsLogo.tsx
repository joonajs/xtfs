export function XtempsMark({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 180"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="xtfs"
    >
      <rect x="0" y="0" width="60" height="60" />
      <rect x="60" y="60" width="60" height="60" />
      <rect x="120" y="0" width="60" height="60" />
      <rect x="120" y="120" width="60" height="60" />
      <rect x="0" y="120" width="60" height="60" />
    </svg>
  );
}

export function XtempsLoader({ className = 'h-6 w-6' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 180"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="status"
      aria-label="Loading"
    >
      <rect x="0" y="0" width="60" height="60" className="animate-pulse" />
      <rect
        x="60"
        y="60"
        width="60"
        height="60"
        className="animate-pulse"
        style={{ animationDelay: '100ms' }}
      />
      <rect
        x="120"
        y="0"
        width="60"
        height="60"
        className="animate-pulse"
        style={{ animationDelay: '200ms' }}
      />
      <rect
        x="120"
        y="120"
        width="60"
        height="60"
        className="animate-pulse"
        style={{ animationDelay: '300ms' }}
      />
      <rect
        x="0"
        y="120"
        width="60"
        height="60"
        className="animate-pulse"
        style={{ animationDelay: '400ms' }}
      />
    </svg>
  );
}
