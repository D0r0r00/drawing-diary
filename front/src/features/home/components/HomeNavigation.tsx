import { NavLink } from "react-router-dom";
import { Bell, BookOpen, Compass, House, Trophy } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
}

const navItems: NavItem[] = [
  { to: "/", label: "피드", icon: House, end: true },
  { to: "/popular", label: "탐색", icon: Compass },
  { to: "/ranking", label: "랭킹", icon: Trophy },
  { to: "/notifications", label: "알림", icon: Bell },
  { to: "/profile", label: "내 일기장", icon: BookOpen },
];

interface HomeNavigationProps {
  unreadCount?: number;
}

export default function HomeNavigation({
  unreadCount = 0,
}: HomeNavigationProps) {
  return (
    <nav className="home-navigation" aria-label="주요 메뉴">
      {navItems.map(({ to, label, icon: Icon, end }) => (
        <NavLink
          key={to}
          to={to}
          end={end}
          className={({ isActive }) =>
            `home-navigation-item ${isActive ? "active" : ""}`
          }
        >
          <span className="navigation-icon">
            <Icon size={20} aria-hidden="true" />
            {to === "/notifications" && unreadCount > 0 && (
              <span className="notification-badge">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </span>
          <span className="navigation-text">{label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
