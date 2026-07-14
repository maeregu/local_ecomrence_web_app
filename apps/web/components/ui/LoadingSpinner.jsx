export function LoadingSpinner({ size = 20, className = '' }) {
  const dimension = typeof size === 'number' ? `${size}px` : size;
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-r-transparent ${className}`}
      style={{ width: dimension, height: dimension }}
      aria-hidden="true"
    />
  );
}
