import { dashboardTopics } from "@/lib/dashboard-topics";
import { DASHBOARD_URL } from "@/lib/site-data";

export function DashboardTopics() {
  return (
    <nav id="topics" className="dashboard-topics" aria-label="More dashboard views">
      {dashboardTopics.map(({ path, name, summary, icon }) => (
        <a key={path} href={DASHBOARD_URL + path}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
            <path d={icon} />
          </svg>
          <strong>{name}
            <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="M4 16 16 4M5 4h11v11" />
            </svg>
          </strong>
          <span>{summary}</span>
        </a>
      ))}
    </nav>
  );
}
