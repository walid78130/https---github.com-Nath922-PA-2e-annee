import { Route, Routes } from "react-router-dom";

import AppShell from "./components/AppShell";
import ProtectedRoute from "./components/ProtectedRoute";
import RoleGuard from "./components/RoleGuard";
import AdminPage from "./pages/AdminPage";
import AnnoncesPage from "./pages/AnnoncesPage";
import BackOfficePage from "./pages/BackOfficePage";
import CataloguePage from "./pages/CataloguePage";
import ConseilsPage from "./pages/ConseilsPage";
import ConteneursPage from "./pages/ConteneursPage";
import DashboardPage from "./pages/DashboardPage";
import DocumentsPage from "./pages/DocumentsPage";
import EvenementsPage from "./pages/EvenementsPage";
import ForumsPage from "./pages/ForumsPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";
import NotificationsPage from "./pages/NotificationsPage";
import PaiementsPage from "./pages/PaiementsPage";
import PlanningPage from "./pages/PlanningPage";
import ProfilPage from "./pages/ProfilPage";
import ProBusinessPage from "./pages/ProBusinessPage";
import ProjetsPage from "./pages/ProjetsPage";
import RegisterPage from "./pages/RegisterPage";
import SalarieWorkspacePage from "./pages/SalarieWorkspacePage";

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route
            path="/annonces"
            element={
              <RoleGuard allowedRoles={["admin", "professionnel", "artisan", "particulier"]}>
                <AnnoncesPage />
              </RoleGuard>
            }
          />
          <Route
            path="/evenements"
            element={
              <RoleGuard allowedRoles={["admin", "salarie", "professionnel", "artisan", "particulier"]}>
                <EvenementsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/catalogue"
            element={
              <RoleGuard allowedRoles={["admin", "professionnel", "artisan", "particulier"]}>
                <CataloguePage />
              </RoleGuard>
            }
          />
          <Route
            path="/planning"
            element={
              <RoleGuard allowedRoles={["salarie", "professionnel", "artisan", "particulier"]}>
                <PlanningPage />
              </RoleGuard>
            }
          />
          <Route
            path="/conseils"
            element={
              <RoleGuard allowedRoles={["admin", "salarie", "professionnel", "artisan", "particulier"]}>
                <ConseilsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/forums"
            element={
              <RoleGuard allowedRoles={["admin", "salarie", "professionnel", "artisan", "particulier"]}>
                <ForumsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/projets"
            element={
              <RoleGuard allowedRoles={["admin", "professionnel", "artisan", "particulier"]}>
                <ProjetsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/conteneurs"
            element={
              <RoleGuard allowedRoles={["admin", "professionnel", "artisan", "particulier"]}>
                <ConteneursPage />
              </RoleGuard>
            }
          />
          <Route
            path="/salarie"
            element={
              <RoleGuard allowedRoles={["admin", "salarie"]}>
                <SalarieWorkspacePage />
              </RoleGuard>
            }
          />
          <Route
            path="/pro"
            element={
              <RoleGuard allowedRoles={["professionnel", "artisan"]}>
                <ProBusinessPage />
              </RoleGuard>
            }
          />
          <Route
            path="/documents"
            element={
              <RoleGuard allowedRoles={["admin", "salarie", "professionnel", "artisan", "particulier"]}>
                <DocumentsPage />
              </RoleGuard>
            }
          />
          <Route
            path="/paiements"
            element={
              <RoleGuard allowedRoles={["admin", "professionnel", "artisan", "particulier"]}>
                <PaiementsPage />
              </RoleGuard>
            }
          />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/profil" element={<ProfilPage />} />
          <Route
            path="/backoffice"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <BackOfficePage />
              </RoleGuard>
            }
          />
          <Route
            path="/admin"
            element={
              <RoleGuard allowedRoles={["admin"]}>
                <AdminPage />
              </RoleGuard>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
