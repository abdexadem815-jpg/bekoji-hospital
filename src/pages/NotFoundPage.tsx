import { Link } from 'react-router-dom';
import { Button } from '../components/ui/Button.tsx';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center text-center px-4">
      <p className="font-mono-tabular text-sm font-semibold text-[#0F5E59]">404</p>
      <h1 className="mt-2 text-xl font-semibold text-slate-900">Page Not Found</h1>
      <p className="mt-1 max-w-sm text-sm text-slate-600">
        The requested hospital workspace route does not exist or has been moved.
      </p>
      <div className="mt-5">
        <Link to="/dashboard">
          <Button>Return to Dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
