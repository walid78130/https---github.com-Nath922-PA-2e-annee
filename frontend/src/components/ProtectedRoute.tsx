import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";

export default function ProtectedRoute() {
  const { user, isBooting } = useAuth();

  if (isBooting) {
    return (
      <div className="screen-center">
        <div className="loader" />
        <p>Chargement de la session...</p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return <Outlet />;
}
