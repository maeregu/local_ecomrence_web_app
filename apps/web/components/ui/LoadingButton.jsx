import { LoadingSpinner } from './LoadingSpinner.jsx';

export function LoadingButton({
  loading = false,
  children,
  loadingText = 'Please wait...',
  className = '',
  disabled,
  ...props
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      {...props}
    >
      {loading ? (
        <span className="inline-flex items-center justify-center gap-2">
          <LoadingSpinner size={18} />
          {loadingText}
        </span>
      ) : children}
    </button>
  );
}
