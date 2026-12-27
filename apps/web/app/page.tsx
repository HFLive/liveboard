import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  FileText,
  BookOpen,
  NotebookPen,
  MessagesSquare,
} from "lucide-react";
import "./home.css";
import { SiteBrandMark } from "@/components/app-shell/SiteBrandMark";
import { ButtonLink } from "@/components/ui/button";

const FEATURES = [
  {
    Icon: FileText,
    title: "资料",
    description: "课程文档与附件资料。",
  },
  {
    Icon: BookOpen,
    title: "课件",
    description: "跟随课堂进度翻页展示。",
  },
  {
    Icon: NotebookPen,
    title: "练习",
    description: "在线作答，客观题自动评分。",
  },
  {
    Icon: MessagesSquare,
    title: "论坛",
    description: "课程相关的提问与讨论。",
  },
] as const;

export default function HomePage() {
  return (
    <main className="marketing-page">
      <nav className="marketing-nav" aria-label="首页导航">
        <Link className="marketing-brand" href="/">
          <SiteBrandMark tone="light" />
          <strong>LiveBoard</strong>
        </Link>
        <Link className="marketing-login-link" href="/login">
          登录
        </Link>
      </nav>

      <section className="marketing-hero">
        <div className="welcome">
          <span className="lesson-art" data-art="0" aria-hidden="true" />
          <div>
            <h1>
              这里是 HFLive 的
              <span className="marketing-keep">
                教学平台<span className="marketing-period">。</span>
              </span>
            </h1>
            <p className="marketing-lede">
              课程资料、课堂课件与在线练习，使用课程团队提供的账号登录。
            </p>
            <div className="marketing-actions">
              <ButtonLink
                className="home-primary-button"
                render={<Link href="/login" />}
              >
                登录
                <ArrowRight aria-hidden="true" className="button-icon right" />
              </ButtonLink>
            </div>
          </div>
        </div>
        <div className="marketing-index">
          {FEATURES.map((feature) => (
            <article key={feature.title}>
              <span aria-hidden="true">
                <feature.Icon />
              </span>
              <h3>{feature.title}</h3>
              <p>{feature.description}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="marketing-footer">
        <span>HFLive</span>
        <a
          href="https://github.com/HFLive/liveboard"
          target="_blank"
          rel="noreferrer"
        >
          GitHub
          <ArrowUpRight aria-hidden="true" />
        </a>
      </footer>
    </main>
  );
}
