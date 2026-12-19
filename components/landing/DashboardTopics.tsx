import { dashboardTopics } from "@/lib/dashboard-topics";
import { GUIDE_PATH } from "@/lib/seo";
import { DASHBOARD_URL } from "@/lib/site-data";

const related: Partial<Record<typeof dashboardTopics[number]["path"], { href: string; label: string }>> = {
  "/agent-supply": { href: GUIDE_PATH, label: "What is the agent economy?" },
  "/standards-adoption": { href: "/agentic-commerce", label: "Agentic commerce data" },
};

function Arrow({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      <path d="M4 16 16 4M5 4h11v11" />
    </svg>
  );
}

export function DashboardTopics() {
  return (
    <nav id="topics" className="dashboard-topics" aria-label="More dashboard views">
      {dashboardTopics.map(({ path, name, summary, icon }) => {
        const link = related[path];
        return (
          <div className="topic-column" key={path}>
            <a className="topic-view" href={DASHBOARD_URL + path}>
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
                <path d={icon} />
              </svg>
              <strong>{name}<Arrow /></strong>
              <span>{summary}</span>
            </a>
            {link && <a className="topic-research" href={link.href}>{link.label}<Arrow size={14} /></a>}
          </div>
        );
      })}
    </nav>
  );
}
