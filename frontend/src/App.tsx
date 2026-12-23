import { BrowserRouter, HashRouter, Navigate, Route, Routes } from "react-router-dom";
import { IS_STATIC_DEMO } from "./api/client";
import { Layout } from "./components/Layout";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";
import { LogSightingPage } from "./pages/LogSightingPage";
import { OverviewPage } from "./pages/OverviewPage";
import { SightingDetailPage } from "./pages/SightingDetailPage";
import { SpeciesDetailPage } from "./pages/SpeciesDetailPage";
import { SpeciesDirectoryPage } from "./pages/SpeciesDirectoryPage";
import { SpeciesMapPage } from "./pages/SpeciesMapPage";
import { VerifierQueuePage } from "./pages/VerifierQueuePage";

function AppRoutes() {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <p>Loading Campus Biodiversity Log...</p>
      </div>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/map" element={<SpeciesMapPage />} />
        <Route path="/log" element={<LogSightingPage />} />
        <Route path="/sightings/:id" element={<SightingDetailPage />} />
        <Route path="/species" element={<SpeciesDirectoryPage />} />
        <Route path="/species/:slug" element={<SpeciesDetailPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/verify" element={<VerifierQueuePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  const Router = IS_STATIC_DEMO ? HashRouter : BrowserRouter;
  return (
    <Router>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </Router>
  );
}

export default App;
