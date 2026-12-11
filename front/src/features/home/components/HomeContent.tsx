import type { User } from "../types/user";
import type { HomeTab } from "../types/home";

import Feed from "./Feed";
import PopularDiary from "./PopularDiary";
import RankingPreview from "./RankingPreview";
import LoginRequired from "./LoginRequired";

interface HomeContentProps {
  user: User | null;
  activeTab: HomeTab;
}

const tabInfo = {
  feed: {
    title: "피드",
    description: "팔로우한 친구들의 오늘",
  },
  popular: {
    title: "탐색",
    description: "새로 올라온 공개 그림일기",
  },
  ranking: {
    title: "랭킹",
    description: "AI 점수와 좋아요로 매긴 순위",
  },
};

export default function HomeContent({ user, activeTab }: HomeContentProps) {
  const isLoggedIn = !!user;

  const info = tabInfo[activeTab];

  return (
    <section className={`home-content home-content-${activeTab}`}>
      <header className="home-content-header">
        <h1>{info.title}</h1>
        <p>{info.description}</p>
      </header>

      <div className="home-content-scroll">
        {activeTab === "feed" && (
          <>{isLoggedIn ? <Feed /> : <LoginRequired />}</>
        )}

        {activeTab === "popular" && <PopularDiary />}

        {activeTab === "ranking" && <RankingPreview />}
      </div>
    </section>
  );
}
