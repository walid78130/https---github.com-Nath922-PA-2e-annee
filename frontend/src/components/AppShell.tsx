import { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  Boxes,
  BriefcaseBusiness,
  CalendarDays,
  Clock3,
  CreditCard,
  FileText,
  FolderKanban,
  Hammer,
  Home,
  LayoutDashboard,
  Lightbulb,
  MessageSquareText,
  PackageCheck,
  PackageSearch,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  User,
  Users,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "../hooks/useAuth";
import { useI18n } from "../hooks/useI18n";
import { type AppRole, hasAnyRole } from "../lib/permissions";
import { notificationsApi } from "../services/api";
import LanguageSwitcher from "./LanguageSwitcher";
import TutorialOverlay from "./TutorialOverlay";
import { getAccountKind, getAccountLabel } from "../lib/account";

interface NavItem {
  to: string;
  label: string;
  roles: AppRole[];
  icon: LucideIcon;
}

function navItem(to: string, label: string, roles: AppRole[], icon: LucideIcon): NavItem {
  return { to, label, roles, icon };
}

export default function AppShell() {
  const { user, logout, isAdmin, hasRole, refreshUser } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const showTutorial = user?.tutoriel_vu === false;
  const accountKind = getAccountKind(user);
  const isProfessional = hasRole("professionnel") || hasRole("artisan");
  const isSalarie = hasRole("salarie");

  const adminNavigation: NavItem[] = [
    navItem("/", t("nav.dashboard.admin", "Dashboard admin"), ["admin"], LayoutDashboard),
    navItem("/backoffice", t("nav.backoffice", "Backoffice"), ["admin"], ShieldCheck),
    navItem("/admin", t("nav.admin", "Utilisateurs"), ["admin"], Users),
    navItem("/annonces", t("nav.annonces.validation", "Validation annonces"), ["admin"], PackageSearch),
    navItem("/projets", t("nav.projets.validation", "Validation projets"), ["admin"], FolderKanban),
    navItem("/evenements", t("nav.evenements.validation", "Validation evenements"), ["admin"], CalendarDays),
    navItem("/conteneurs", t("nav.conteneurs.validation", "Validation depots"), ["admin"], Boxes),
    navItem("/catalogue", t("nav.catalogue", "Catalogue"), ["admin"], ShoppingBag),
    navItem("/conseils", t("nav.conseils", "Conseils"), ["admin"], Lightbulb),
    navItem("/forums", t("nav.moderation", "Moderation"), ["admin"], MessageSquareText),
    navItem("/paiements", t("nav.paiements", "Paiements"), ["admin"], CreditCard),
    navItem("/documents", t("nav.documents", "Documents"), ["admin"], FileText),
    navItem("/notifications", t("nav.notifications", "Notifications"), ["admin"], Bell),
    navItem("/profil", t("nav.profile", "Profil"), ["admin"], User),
  ];

  const particularNavigation: NavItem[] = [
    navItem("/", t("nav.accueil", "Accueil"), ["particulier"], Home),
    navItem("/annonces", t("nav.my.annonces", "Mes annonces"), ["particulier"], PackageSearch),
    navItem("/conteneurs", t("nav.my.depots", "Mes depots"), ["particulier"], PackageCheck),
    navItem("/projets", t("nav.my.projects", "Mes projets"), ["particulier"], FolderKanban),
    navItem("/evenements", t("nav.evenements", "Evenements"), ["particulier"], CalendarDays),
    navItem("/planning", t("nav.planning", "Planning"), ["particulier"], Clock3),
    navItem("/catalogue", t("nav.catalogue", "Catalogue"), ["particulier"], ShoppingBag),
    navItem("/conseils", t("nav.conseils", "Conseils"), ["particulier"], Lightbulb),
    navItem("/forums", t("nav.forum", "Forum"), ["particulier"], MessageSquareText),
    navItem("/paiements", t("nav.paiements", "Paiements"), ["particulier"], CreditCard),
    navItem("/documents", t("nav.documents", "Documents"), ["particulier"], FileText),
    navItem("/notifications", t("nav.notifications", "Notifications"), ["particulier"], Bell),
    navItem("/profil", t("nav.profile", "Profil"), ["particulier"], User),
  ];

  const professionalNavigation: NavItem[] = [
    navItem("/", t("nav.accueil", "Accueil"), ["professionnel", "artisan"], Home),
    navItem("/annonces", t("nav.pro.materials", "Annonces matieres"), ["professionnel", "artisan"], PackageSearch),
    navItem("/catalogue", t("nav.pro.services", "Services pro"), ["professionnel", "artisan"], ShoppingBag),
    navItem("/conteneurs", t("nav.scan", "Depots & scan"), ["professionnel", "artisan"], ScanLine),
    navItem("/projets", t("nav.projets.pro", "Realisations"), ["professionnel", "artisan"], FolderKanban),
    navItem("/evenements", t("nav.evenements", "Evenements"), ["professionnel", "artisan"], CalendarDays),
    navItem("/planning", t("nav.planning", "Planning"), ["professionnel", "artisan"], Clock3),
    navItem("/pro", t("nav.pro", "Espace pro"), ["professionnel", "artisan"], BriefcaseBusiness),
    navItem("/conseils", t("nav.conseils", "Ressources"), ["professionnel", "artisan"], Lightbulb),
    navItem("/paiements", t("nav.paiements", "Paiements"), ["professionnel", "artisan"], CreditCard),
    navItem("/documents", t("nav.documents", "Documents"), ["professionnel", "artisan"], FileText),
    navItem("/notifications", t("nav.notifications", "Notifications"), ["professionnel", "artisan"], Bell),
    navItem("/profil", t("nav.profile", "Profil"), ["professionnel", "artisan"], Hammer),
  ];

  const salarieNavigation: NavItem[] = [
    navItem("/", t("nav.accueil", "Accueil"), ["salarie"], Home),
    navItem("/salarie", t("nav.salarie", "Espace salarie"), ["salarie"], BookOpen),
    navItem("/evenements", t("nav.evenements", "Evenements"), ["salarie"], CalendarDays),
    navItem("/conseils", t("nav.conseils", "Conseils"), ["salarie"], Lightbulb),
    navItem("/forums", t("nav.forum", "Forum"), ["salarie"], MessageSquareText),
    navItem("/planning", t("nav.planning", "Planning"), ["salarie"], Clock3),
    navItem("/notifications", t("nav.notifications", "Notifications"), ["salarie"], Bell),
    navItem("/profil", t("nav.profile", "Profil"), ["salarie"], User),
  ];

  const clientNavigation =
    accountKind === "professionnel"
      ? professionalNavigation
      : accountKind === "salarie"
        ? salarieNavigation
        : particularNavigation;

  const navigation = (isAdmin ? adminNavigation : clientNavigation).filter((item) =>
    hasAnyRole(hasRole, item.roles),
  );

  useEffect(() => {
    let active = true;

    async function loadUnreadNotifications() {
      if (!user) {
        setUnreadNotifications(0);
        return;
      }

      try {
        const response = await notificationsApi.list();
        if (active) {
          setUnreadNotifications(response.non_lues || 0);
        }
      } catch {
        if (active) {
          setUnreadNotifications(0);
        }
      }
    }

    loadUnreadNotifications();
    const interval = window.setInterval(loadUnreadNotifications, 30000);
    window.addEventListener("focus", loadUnreadNotifications);
    window.addEventListener("notifications:changed", loadUnreadNotifications);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", loadUnreadNotifications);
      window.removeEventListener("notifications:changed", loadUnreadNotifications);
    };
  }, [user?.id, location.pathname]);

  function renderNavLabel(item: NavItem, iconOnly = false) {
    const showBadge = item.to === "/notifications" && unreadNotifications > 0;
    const Icon = item.icon;
    return (
      <>
        <Icon className="nav-icon" aria-hidden="true" size={18} strokeWidth={2.1} />
        <span className={iconOnly ? "visually-hidden" : undefined}>{item.label}</span>
        {showBadge ? (
          <span className="notification-badge" aria-label={`${unreadNotifications} notifications non lues`}>
            {unreadNotifications > 9 ? "9+" : unreadNotifications}
          </span>
        ) : null}
      </>
    );
  }

  if (!isAdmin) {
    return (
      <div className="client-shell">
        <header className="client-header">
          <NavLink to="/" className="client-brand" end>
            <span className="client-brand__mark">UC</span>
            <span>
              <span className="client-brand__eyebrow">UpcycleConnect</span>
              <strong>{t("shell.brand.title", "Marketplace circulaire")}</strong>
            </span>
          </NavLink>

          <nav className="client-nav" aria-label="Navigation client">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === "/"}
                className={({ isActive }) =>
                  isActive ? "client-nav__link client-nav__link--active" : "client-nav__link"
                }
                aria-label={item.label}
                title={item.label}
                data-tooltip={item.label}
              >
                {renderNavLabel(item, true)}
              </NavLink>
            ))}
          </nav>

          <div className="client-account">
            <LanguageSwitcher />
            <div>
              <strong>{user?.prenom}</strong>
              <span>{getAccountLabel(user)}</span>
            </div>
            <button className="button button--ghost button--small" onClick={logout} type="button">
              {t("shell.account.logout", "Sortir")}
            </button>
          </div>
        </header>

        <main className="client-main">
          <section className="client-hero">
            <div>
              <p className="client-hero__eyebrow">
              {isProfessional
                  ? t("shell.hero.pro.eyebrow", "Services, contrats et activite pro")
                  : isSalarie
                    ? t("shell.hero.staff.eyebrow", "Animations, contenus et moderation")
                  : t("shell.hero.client.eyebrow", "Objets, ateliers et projets durables")}
              </p>
              <h1>
                {isProfessional
                  ? t("shell.hero.pro.title", "Pilotez vos actions de reemploi.")
                  : isSalarie
                    ? t("shell.hero.staff.title", "Suivez vos missions plateforme.")
                  : t("shell.hero.client.title", "Donnez une seconde vie aux matériaux.")}
              </h1>
            </div>
            <div className="client-hero__actions">
              <NavLink className="button button--accent" to={isProfessional ? "/catalogue" : isSalarie ? "/evenements" : "/annonces"}>
                {isProfessional
                  ? t("shell.hero.pro.primary", "Proposer un service")
                  : isSalarie
                    ? t("shell.hero.staff.primary", "Créer un evenement")
                  : t("shell.hero.client.primary", "Deposer une annonce")}
              </NavLink>
              <NavLink className="button button--ghost" to={isProfessional ? "/pro" : isSalarie ? "/forums" : "/catalogue"}>
                {isProfessional
                  ? t("shell.hero.pro.secondary", "Ouvrir l'espace pro")
                  : isSalarie
                    ? t("shell.hero.staff.secondary", "Moderer le forum")
                  : t("shell.hero.client.secondary", "Explorer le catalogue")}
              </NavLink>
            </div>
          </section>

          <div className="client-page">
            <Outlet />
          </div>
        </main>
        {showTutorial ? <TutorialOverlay isProfessional={isProfessional} onDone={refreshUser} /> : null}
      </div>
    );
  }

  return (
    <div className="app-shell app-shell--admin">
      <aside className="shell-sidebar">
        <div className="brand-block">
          <div className="brand-mark">BO</div>
          <div>
            <p className="brand-eyebrow">Backoffice</p>
            <h1 className="brand-title">UpcycleConnect</h1>
          </div>
        </div>

        <nav className="nav-list" aria-label="Navigation principale">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                isActive ? "nav-link nav-link--active" : "nav-link"
              }
              title={item.label}
            >
              {renderNavLabel(item)}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-panel">
          <p className="sidebar-panel__label">Administrateur</p>
          <strong>
            {user?.prenom} {user?.nom}
          </strong>
          <p className="muted">{user?.email}</p>
          <p className="muted">
            {getAccountLabel(user)}
          </p>
          <LanguageSwitcher />
          <button className="button button--ghost" onClick={logout} type="button">
            {t("shell.admin.logout", "Se deconnecter")}
          </button>
        </div>
      </aside>

      <main className="shell-main">
        <header className="topbar">
          <div>
            <p className="topbar__eyebrow">{t("shell.admin.eyebrow", "Console administrative")}</p>
            <p className="topbar__copy">
              {t("shell.admin.copy", "Validation, moderation, utilisateurs et pilotage de l'activite.")}
            </p>
          </div>
        </header>

        <div className="page">
          <Outlet />
        </div>
      </main>
      {showTutorial ? <TutorialOverlay isProfessional={false} onDone={refreshUser} /> : null}
    </div>
  );
}
