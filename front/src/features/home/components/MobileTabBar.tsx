import { NavLink } from "react-router-dom";
import { BookOpen, Compass, House, Plus, Trophy } from "lucide-react";
import { useCreateDiary } from "../hooks/useCreateDiary";

const tabs = [
  { to: "/", label: "피드", icon: House, end: true },
  { to: "/popular", label: "탐색", icon: Compass },
];

const tabsAfter = [
  { to: "/ranking", label: "랭킹", icon: Trophy },
  { to: "/profile", label: "내 일기장", icon: BookOpen },
];

// 모바일 하단 탭바 (가운데 버튼이 일기 쓰기)
export default function MobileTabBar() {
  const { creating, createDiary } = useCreateDiary();

  const renderTab = ({
    to,
    label,
    icon: Icon,
    end,
  }: {
    to: string;
    label: string;
    icon: typeof House;
    end?: boolean;
  }) => (
    <NavLink
      key={to}
      to={to}
      end={end}
      className={({ isActive }) => `tabbar-item ${isActive ? "active" : ""}`}
    >
      <Icon size={22} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  );

  return (
    <nav className="home-tabbar" aria-label="하단 메뉴">
      {tabs.map(renderTab)}

      <button
        type="button"
        className="tabbar-create"
        onClick={createDiary}
        disabled={creating}
        aria-label="그림일기 쓰기"
      >
        <Plus size={24} aria-hidden="true" />
      </button>

      {tabsAfter.map(renderTab)}
    </nav>
  );
}
