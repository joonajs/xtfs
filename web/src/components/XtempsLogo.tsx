export function XtempsMark({
  className = 'h-5 w-5',
  accentCenter = true,
}: {
  className?: string;
  accentCenter?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 180 180"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="0" y="0" width="60" height="60" />
      <rect
        x="60"
        y="60"
        width="60"
        height="60"
        fill={accentCenter ? 'var(--accent, #ff4500)' : 'currentColor'}
      />
      <rect x="120" y="0" width="60" height="60" />
      <rect x="120" y="120" width="60" height="60" />
      <rect x="0" y="120" width="60" height="60" />
    </svg>
  );
}

export function XtempsLogo({
  className = 'h-5 w-auto',
  accentCenter = true,
}: {
  className?: string;
  accentCenter?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 1114 180"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="XTEMPS"
    >
      <path d="M0 0H60V60H0V0Z" />
      <path
        d="M60 60H120V120H60V60Z"
        fill={accentCenter ? 'var(--accent, #ff4500)' : 'currentColor'}
      />
      <path d="M120 0H180V60H120V0Z" />
      <path d="M120 120H180V180H120V120Z" />
      <path d="M0 120H60V180H0V120Z" />
      <path d="M296 0H306V180H296V0Z" opacity="0.32" />
      <path d="M1065.92 68.8556C1065.92 72.4776 1067.26 75.1065 1069.95 76.7422C1072.64 78.7284 1078.36 80.7731 1087.13 82.8762C1096.36 85.0961 1103.07 88.1339 1107.28 91.9896C1111.6 95.8453 1113.77 101.395 1113.77 108.639C1113.77 116.234 1110.9 122.368 1105.18 127.041C1099.57 131.715 1092.21 134.051 1083.1 134.051C1069.89 134.051 1057.98 129.378 1047.34 120.031L1056.46 109.165C1065.34 116.759 1074.33 120.557 1083.45 120.557C1088 120.557 1091.68 119.563 1094.49 117.577C1097.29 115.474 1098.69 112.787 1098.69 109.515C1098.69 106.244 1097.41 103.673 1094.84 101.804C1092.38 99.9346 1087.94 98.2405 1081.52 96.7216C1070.42 94.1511 1062.71 91.1133 1058.38 87.6082C1053.36 83.7525 1050.85 77.8522 1050.85 69.9071C1050.85 62.1958 1053.65 56.1786 1059.26 51.8556C1064.87 47.4157 1072.05 45.1958 1080.82 45.1958C1092.62 45.1958 1102.72 48.6425 1111.14 55.536L1103.43 66.402C1100.85 64.0652 1097.41 62.1958 1093.09 60.7937C1088.76 59.2748 1084.5 58.5154 1080.29 58.5154C1075.97 58.5154 1072.46 59.4501 1069.78 61.3195C1067.21 63.0721 1065.92 65.5841 1065.92 68.8556Z" />
      <path d="M962.393 47.2988C975.245 47.2988 984.65 49.8109 990.609 54.8349C996.685 59.7421 999.722 67.3951 999.722 77.7937C999.722 88.0755 996.685 95.67 990.609 100.577C984.533 105.368 975.186 107.763 962.568 107.763H947.496V133H932.949V47.2988H962.393ZM964.145 94.7937C971.856 94.7937 977.231 93.3332 980.269 90.4122C983.423 87.4913 985.001 82.8762 985.001 76.5669C985.001 70.7249 983.19 66.5772 979.568 64.1236C975.946 61.67 970.104 60.4432 962.042 60.4432H947.496V94.7937H964.145Z" />
      <path d="M789.568 133H775.022V47.2988H797.63L823.393 101.103L849.331 47.2988H871.764V133H857.393V66.0514L827.424 125.464H819.362L789.568 66.0514V133Z" />
      <path d="M717.725 47.2988V60.7937H671.983V83.5772H712.993V96.371H671.983V119.33H719.127V133H657.436V47.2988H717.725Z" />
      <path d="M578.25 60.4432V133H563.704V60.4432H537.765V47.2988H604.188V60.4432H578.25Z" />
      <path d="M476.742 133L455.536 100.752H455.01L433.804 133H415.928L445.371 89.0102L417.856 47.2988H435.907L455.01 76.2164H455.536L474.814 47.2988H492.691L465.35 89.0102L494.794 133H476.742Z" />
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
      <rect x="60" y="60" width="60" height="60" fill="var(--accent, #ff4500)" />
      <rect
        x="120"
        y="0"
        width="60"
        height="60"
        className="animate-pulse"
        style={{ animationDelay: '150ms' }}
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
        style={{ animationDelay: '450ms' }}
      />
    </svg>
  );
}
