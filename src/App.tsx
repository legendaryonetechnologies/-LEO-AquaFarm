import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { PondsPage } from './pages/PondsPage';
import { BatchesPage } from './pages/BatchesPage';
import { InventoryPage } from './pages/InventoryPage';
import { ObservationsPage } from './pages/ObservationsPage';
import { HarvestsPage } from './pages/HarvestsPage';
import { SalesPage } from './pages/SalesPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/ponds" element={<PondsPage />} />
          <Route path="/ponds/:id" element={<PondsPage />} />
          <Route path="/batches" element={<BatchesPage />} />
          <Route path="/batches/:id" element={<BatchesPage />} />
          <Route path="/inventory" element={<InventoryPage />} />
          <Route path="/inventory/:id" element={<InventoryPage />} />
          <Route path="/observations" element={<ObservationsPage />} />
          <Route path="/observations/:id" element={<ObservationsPage />} />
          <Route path="/harvests" element={<HarvestsPage />} />
          <Route path="/harvests/:id" element={<HarvestsPage />} />
          <Route path="/sales" element={<SalesPage />} />
          <Route path="/sales/:id" element={<SalesPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
