export function ProgressiveTopBlur({
  visible,
  heightClass = 'h-11',
}: {
  visible: boolean;
  heightClass?: string;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 z-20 transition-opacity duration-200 ${heightClass} ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        className="absolute inset-0 backdrop-blur-[1px]"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 55%, transparent 100%)',
        }}
      />
      <div
        className="absolute inset-0 backdrop-blur-[3px]"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, black 35%, transparent 75%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 35%, transparent 75%)',
        }}
      />
      <div
        className="absolute inset-0 backdrop-blur-[7px]"
        style={{
          maskImage: 'linear-gradient(to bottom, black 0%, black 18%, transparent 50%)',
          WebkitMaskImage: 'linear-gradient(to bottom, black 0%, black 18%, transparent 50%)',
        }}
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(to bottom, var(--bg) 0%, color-mix(in srgb, var(--bg) 60%, transparent) 38%, transparent 100%)',
        }}
      />
    </div>
  );
}
