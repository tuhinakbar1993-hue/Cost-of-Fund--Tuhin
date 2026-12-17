import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './firebase/authContext';
import { ErrorBoundary } from './ui/ErrorBoundary';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <AuthProvider>
      <App />
    </AuthProvider>
  </ErrorBoundary>
);
