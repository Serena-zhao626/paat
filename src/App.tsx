import { useContext } from 'react';
import { DBProvider, DBContext } from './context/DBContext';
import { AuthProvider, AuthContext } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { AppShell } from './components/layout/AppShell';
import { LockScreen } from './components/auth/LockScreen';

function SyncLayer() {
  const { refresh } = useContext(DBContext);
  return (
    <SyncProvider onDataChanged={refresh}>
      <AppShell />
    </SyncProvider>
  );
}

function AppContent() {
  const { isLocked } = useContext(AuthContext);
  if (isLocked) return <LockScreen />;
  return (
    <DBProvider>
      <SyncLayer />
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
