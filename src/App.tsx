/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PlatformProvider } from './context/PlatformContext';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { VehiclesPage } from './pages/VehiclesPage';
import { VehicleDetailPage } from './pages/VehicleDetailPage';
import { ConfiguratorPage } from './pages/ConfiguratorPage';
import { ComparatorPage } from './pages/ComparatorPage';
import { AccessoriesPage } from './pages/AccessoriesPage';
import { AcquisitionPage } from './pages/AcquisitionPage';
import { InvestmentPage } from './pages/InvestmentPage';
import { AccountPage } from './pages/AccountPage';
import { AdminPage } from './pages/AdminPage';
import { OrderCheckoutPage } from './pages/OrderCheckoutPage';
import { SupportPage } from './pages/SupportPage';
import { LegalPage } from './pages/LegalPage';
import { ChargingPage } from './pages/ChargingPage';
import { NewsPage } from './pages/NewsPage';

export default function App() {
  return (
    <BrowserRouter>
      <PlatformProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/vehicules" element={<VehiclesPage />} />
            <Route path="/vehicules/:slug" element={<VehicleDetailPage />} />
            <Route path="/configurateur" element={<ConfiguratorPage />} />
            <Route path="/comparateur" element={<ComparatorPage />} />
            <Route path="/accessoires" element={<AccessoriesPage />} />
            <Route path="/recharge" element={<ChargingPage />} />
            <Route path="/actualites" element={<NewsPage />} />
            <Route path="/acquisition" element={<AcquisitionPage />} />
            <Route path="/commande" element={<OrderCheckoutPage />} />
            <Route path="/investissement" element={<InvestmentPage />} />
            <Route path="/compte" element={<AccountPage />} />
            <Route path="/connexion" element={<AccountPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/assistance" element={<SupportPage />} />
            <Route path="/mentions-legales" element={<LegalPage />} />
            <Route path="/rgpd" element={<LegalPage />} />
            <Route path="/confidentialite" element={<LegalPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </PlatformProvider>
    </BrowserRouter>
  );
}
