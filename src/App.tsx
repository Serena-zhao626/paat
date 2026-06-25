import { useContext } from 'react';
import { DBProvider } from './context/DBContext';
import { AuthProvider, AuthContext } from './context/AuthContext';
import { AppShell } from './components/layout/AppShell';
import { LockScreen } from './components/auth/LockScreen';

function AppContent() {
  const { isLocked } = useContext(AuthContext);
  if (isLocked) return <LockScreen />;
  return (
    <DBProvider>
      <AppShell />
    </DBProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}
