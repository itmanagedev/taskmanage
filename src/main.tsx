import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from '@/src/components/error-boundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
