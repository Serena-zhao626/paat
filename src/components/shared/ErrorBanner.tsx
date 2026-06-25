export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="bg-red-50 border border-red-200 rounded-lg p-4 mx-4 mt-4">
      <p className="text-red-700 text-sm mb-2">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="text-red-600 text-sm font-medium underline hover:text-red-800"
        >
          重试
        </button>
      )}
    </div>
  );
}
